package expo.modules.t3terminal

import java.io.ByteArrayOutputStream

/** Largest clipboard text an OSC 52 write may set; bigger clips could overflow the binder. */
internal const val OSC52_MAX_DECODED_BYTES = 1024 * 1024

// "52;" + targets + ";" + base64 payload. Anything longer is dropped without being buffered.
private const val OSC52_MAX_BODY_BYTES = (OSC52_MAX_DECODED_BYTES + 2) / 3 * 4 + 64

private const val ESC: Int = 0x1B
private const val BEL: Int = 0x07
private const val CAN: Int = 0x18
private const val SUB: Int = 0x1A

/**
 * Finds OSC 52 clipboard writes (`ESC ] 52 ; targets ; base64 BEL|ESC \`) in terminal output.
 *
 * libghostty-vt parses OSC 52 but has no clipboard effect, so the terminal view scans live
 * output itself. State carries across [scan] calls, so a sequence split between output chunks
 * is still found. Reads (`?`), empty payloads, invalid base64 and oversized clips are ignored.
 */
internal class TerminalOsc52Scanner {
  private enum class State { GROUND, ESCAPE, OSC, OSC_ESCAPE }

  private var state = State.GROUND
  private val body = ByteArrayOutputStream()

  // True once the OSC is known not to be a usable OSC 52; its bytes are skipped, not kept.
  private var ignoring = false

  /** Returns the clipboard texts written by OSC 52 sequences completed in [data]. */
  fun scan(data: ByteArray): List<String> {
    val writes = mutableListOf<String>()
    for (byte in data) {
      val b = byte.toInt() and 0xFF
      when (state) {
        State.GROUND -> if (b == ESC) state = State.ESCAPE
        State.ESCAPE -> state = afterEscape(b)
        State.OSC -> when (b) {
          BEL -> finishOsc()?.let(writes::add)
          ESC -> state = State.OSC_ESCAPE
          CAN, SUB -> state = State.GROUND
          else -> append(b)
        }
        // ESC \ ends the OSC; any other escape aborts it and starts a new sequence.
        State.OSC_ESCAPE -> if (b == '\\'.code) {
          finishOsc()?.let(writes::add)
        } else {
          state = afterEscape(b)
        }
      }
    }
    return writes
  }

  /** Forgets a partial sequence, e.g. when the terminal is reset. */
  fun reset() {
    state = State.GROUND
    body.reset()
    ignoring = false
  }

  private fun afterEscape(b: Int): State = when (b) {
    ']'.code -> startOsc()
    ESC -> State.ESCAPE
    else -> State.GROUND
  }

  private fun startOsc(): State {
    body.reset()
    ignoring = false
    return State.OSC
  }

  private fun append(b: Int) {
    if (ignoring) return
    val index = body.size()
    if ((index < OSC52_PREFIX.size && b != OSC52_PREFIX[index]) || index >= OSC52_MAX_BODY_BYTES) {
      ignoring = true
      body.reset()
      return
    }
    body.write(b)
  }

  private fun finishOsc(): String? {
    state = State.GROUND
    val complete = !ignoring && body.size() >= OSC52_PREFIX.size
    val bytes = if (complete) body.toByteArray() else null
    body.reset()
    ignoring = false
    return bytes?.let(::decodeOsc52Write)
  }

  private companion object {
    val OSC52_PREFIX = intArrayOf('5'.code, '2'.code, ';'.code)
  }
}

// Empty targets mean the default (s0). Only one system clipboard exists, so the clipboard,
// primary and selection targets all map to it; numbered cut buffers are not supported.
private val OSC52_CLIPBOARD_TARGETS = setOf('c', 'p', 's')

/** Decodes the body of an OSC 52 sequence (`52;targets;payload`) into clipboard text, if any. */
internal fun decodeOsc52Write(body: ByteArray): String? {
  val payload = osc52WritePayload(String(body, Charsets.US_ASCII)) ?: return null
  return decodeBase64(payload)
    ?.takeIf { it.isNotEmpty() && it.size <= OSC52_MAX_DECODED_BYTES }
    ?.let { String(it, Charsets.UTF_8) }
}

/** The base64 payload of a clipboard write; null for reads, other targets and other OSCs. */
private fun osc52WritePayload(body: String): String? =
  body.split(';', limit = 3)
    .takeIf { parts -> parts.size == 3 && parts[0] == "52" && writesClipboard(parts[1]) }
    ?.get(2)
    // "?" asks the terminal to report the clipboard; never expose it to programs in the shell.
    ?.takeIf { it.isNotEmpty() && it != "?" }

private fun writesClipboard(targets: String): Boolean =
  targets.isEmpty() || targets.any(OSC52_CLIPBOARD_TARGETS::contains)

/**
 * Standard base64 (RFC 4648) with optional padding. Returns null for invalid input.
 * Hand-rolled because java.util.Base64 needs API 26 and android.util.Base64 is not on the JVM.
 */
internal fun decodeBase64(input: String): ByteArray? {
  val trimmed = input.trimEnd('=')
  val values = trimmed.map(::base64Value)
  val invalid = input.length - trimmed.length > 2 || trimmed.length % 4 == 1 || values.any { it < 0 }
  if (invalid) return null
  val out = ByteArrayOutputStream(trimmed.length * 3 / 4)
  var buffer = 0
  var bits = 0
  for (value in values) {
    buffer = (buffer shl 6) or value
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out.write((buffer shr bits) and 0xFF)
    }
  }
  return out.toByteArray()
}

private fun base64Value(char: Char): Int = when (char) {
  in 'A'..'Z' -> char - 'A'
  in 'a'..'z' -> char - 'a' + 26
  in '0'..'9' -> char - '0' + 52
  '+' -> 62
  '/' -> 63
  else -> -1
}
