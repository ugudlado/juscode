import { RELEASE_REPOSITORY } from "@t3tools/shared/cleanBuild";
import { T } from "gt-react";
import { cn } from "~/lib/utils";

import { CommandBlock } from "./CommandBlock";

/**
 * Setup steps for another computer: install `t3`, then run `command`. Both installers are shown
 * because the browser showing this is often not the computer being set up.
 */
export function InstallT3Commands({
  command,
  className,
}: {
  readonly command: string;
  readonly className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      {/* juscode: upstream's installer would fetch a build without the fork's switches. */}
      <p className="text-xs text-muted-foreground">
        <T>Linux (needs gh with access to the fork)</T>
      </p>
      <CommandBlock
        command={`gh repo clone ${RELEASE_REPOSITORY} juscode && sh juscode/scripts/clean-update-server.sh`}
      />
      <p className="text-xs text-muted-foreground">
        <T>Then</T>
      </p>
      <CommandBlock command={command} />
      <p className="text-xs text-muted-foreground">
        <T>
          Skip the install if you already have <code className="font-mono">t3</code>. If{" "}
          <code className="font-mono">t3</code> is not found after installing, add the folder the
          installer names to your PATH.
        </T>
      </p>
    </div>
  );
}
