package expo.modules.t3terminal

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class TerminalOsc52ScannerTest {
  private val scanner = TerminalOsc52Scanner()

  private fun scan(vararg chunks: String): List<String> =
    chunks.flatMap { scanner.scan(it.toByteArray(Charsets.UTF_8)) }

  private fun base64(text: String): String =
    java.util.Base64.getEncoder().encodeToString(text.toByteArray(Charsets.UTF_8))

  @Test
  fun findsWriteTerminatedByBel() {
    assertEquals(listOf("hello"), scan("before\u001b]52;c;${base64("hello")}\u0007after"))
  }

  @Test
  fun findsWriteTerminatedByStringTerminator() {
    assertEquals(listOf("hello"), scan("\u001b]52;c;${base64("hello")}\u001b\\"))
  }

  @Test
  fun findsWriteSplitAcrossChunks() {
    val sequence = "\u001b]52;c;${base64("split clip")}\u001b\\"
    val chunks = sequence.map { it.toString() }.toTypedArray()
    assertEquals(listOf("split clip"), scan(*chunks))
  }

  @Test
  fun findsWriteWithTerminatorSplitBetweenEscapeAndBackslash() {
    assertEquals(listOf("x"), scan("\u001b]52;c;${base64("x")}\u001b", "\\"))
  }

  @Test
  fun acceptsClipboardPrimarySelectionAndEmptyTargets() {
    assertEquals(listOf("c"), scan("\u001b]52;c;${base64("c")}\u0007"))
    assertEquals(listOf("p"), scan("\u001b]52;p;${base64("p")}\u0007"))
    assertEquals(listOf("s"), scan("\u001b]52;s0;${base64("s")}\u0007"))
    assertEquals(listOf("empty"), scan("\u001b]52;;${base64("empty")}\u0007"))
  }

  @Test
  fun ignoresCutBufferOnlyTargets() {
    assertEquals(emptyList<String>(), scan("\u001b]52;0;${base64("cut")}\u0007"))
  }

  @Test
  fun ignoresReadRequests() {
    assertEquals(emptyList<String>(), scan("\u001b]52;c;?\u0007", "\u001b]52;c;?\u001b\\"))
  }

  @Test
  fun ignoresEmptyPayload() {
    assertEquals(emptyList<String>(), scan("\u001b]52;c;\u0007"))
  }

  @Test
  fun ignoresInvalidBase64() {
    assertEquals(emptyList<String>(), scan("\u001b]52;c;not*base64\u0007", "\u001b]52;c;A\u0007"))
  }

  @Test
  fun ignoresOversizedClipAndRecovers() {
    val oversized = base64("a".repeat(OSC52_MAX_DECODED_BYTES + 1))
    assertEquals(emptyList<String>(), scan("\u001b]52;c;$oversized\u0007"))
    assertEquals(listOf("ok"), scan("\u001b]52;c;${base64("ok")}\u0007"))
  }

  @Test
  fun acceptsClipAtSizeLimit() {
    val text = "a".repeat(OSC52_MAX_DECODED_BYTES)
    assertEquals(listOf(text), scan("\u001b]52;c;${base64(text)}\u0007"))
  }

  @Test
  fun decodesUtf8Text() {
    assertEquals(listOf("héllo ✓ 日本"), scan("\u001b]52;c;${base64("héllo ✓ 日本")}\u0007"))
  }

  @Test
  fun ignoresOtherOscSequences() {
    assertEquals(
      emptyList<String>(),
      scan(
        "\u001b]0;title\u0007",
        "\u001b]7;file:///tmp\u001b\\",
        "\u001b]520;c;${base64("x")}\u0007",
      ),
    )
  }

  @Test
  fun abortedOscDoesNotSwallowNextWrite() {
    // CSI inside an unterminated OSC aborts it; the following OSC 52 still counts.
    assertEquals(
      listOf("next"),
      scan("\u001b]52;c;${base64("lost")}\u001b[0m", "\u001b]52;c;${base64("next")}\u0007"),
    )
  }

  @Test
  fun cancelAbortsOsc() {
    assertEquals(emptyList<String>(), scan("\u001b]52;c;${base64("x")}\u0018\u0007"))
  }

  @Test
  fun findsSeveralWritesInOneChunk() {
    assertEquals(
      listOf("one", "two"),
      scan("\u001b]52;c;${base64("one")}\u0007text\u001b]52;c;${base64("two")}\u001b\\"),
    )
  }

  @Test
  fun resetDropsPartialSequence() {
    scan("\u001b]52;c;${base64("partial")}")
    scanner.reset()
    assertEquals(emptyList<String>(), scan("\u0007"))
  }

  @Test
  fun decodesBase64WithAndWithoutPadding() {
    assertArrayEquals("hi".toByteArray(), decodeBase64("aGk="))
    assertArrayEquals("hi".toByteArray(), decodeBase64("aGk"))
    assertArrayEquals("hey".toByteArray(), decodeBase64("aGV5"))
    assertNull(decodeBase64("aG=k"))
    assertNull(decodeBase64("a==="))
  }
}
