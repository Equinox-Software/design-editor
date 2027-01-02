// What the computer is told to run for updates, in the words of each system.

import { createHash } from "node:crypto";
import { HELPER_LINK } from "../../src/core/product/update-helper.ts";

export interface Job {
  /** Where bun is. */
  bun: string;
  /** What bun runs. */
  script: string;
  root: string;
}

/** Hours between two tries. Most of them end at once, because one success a day is enough. */
const EVERY = 2;

/** Every clone has its own job. */
export const jobName = ({ root }: Job): string => `slate-update-${createHash("sha256").update(root).digest("hex").slice(0, 8)}`;

const xml = (text: string): string => text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);
/** Keeps the window of a console program away. */
const headless = ({ bun, script }: Job, argument: string): string => `--headless "${bun}" "${script}" "${argument}"`;

export const windowsTask = (job: Job): string => `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Gets the newest version of Slate once a day.</Description></RegistrationInfo>
  <Triggers>
    <CalendarTrigger>
      <Repetition><Interval>PT${EVERY}H</Interval><Duration>P1D</Duration></Repetition>
      <StartBoundary>2026-01-01T00:10:00</StartBoundary>
      <ScheduleByDay><DaysInterval>1</DaysInterval></ScheduleByDay>
    </CalendarTrigger>
  </Triggers>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <ExecutionTimeLimit>PT10M</ExecutionTimeLimit>
  </Settings>
  <Actions>
    <Exec>
      <Command>conhost.exe</Command>
      <Arguments>${xml(headless(job, "daily"))}</Arguments>
      <WorkingDirectory>${xml(job.root)}</WorkingDirectory>
    </Exec>
  </Actions>
</Task>
`;

export const windowsLinkCommand = (job: Job): string => `conhost.exe ${headless(job, "%1")}`;

const quoted = (path: string): string => `"${path.replace(/[\\"`$]/g, "\\$&")}"`;
const unitPath = (path: string): string => `"${path.replace(/[\\"]/g, "\\$&").replaceAll("%", "%%").replaceAll("$", "$$$$")}"`;

export const systemdService = ({ bun, script, root }: Job): string => `[Unit]
Description=Gets the newest version of Slate

[Service]
Type=oneshot
WorkingDirectory=${root.replaceAll("%", "%%")}
ExecStart=${unitPath(bun)} ${unitPath(script)} daily
TimeoutStartSec=10min
`;

export const systemdTimer = `[Unit]
Description=Gets the newest version of Slate once a day

[Timer]
OnCalendar=00/${EVERY}:10
Persistent=true

[Install]
WantedBy=timers.target
`;

export const cronLine = (job: Job): string =>
  `10 */${EVERY} * * * ${quoted(job.bun).replaceAll("%", "\\%")} ${quoted(job.script).replaceAll("%", "\\%")} daily >/dev/null 2>&1 # ${jobName(job)}`;

export const desktopEntry = ({ bun, script }: Job): string => {
  const argument = (path: string): string => quoted(path).replaceAll("\\", "\\\\").replaceAll("%", "%%");
  return `[Desktop Entry]
Type=Application
Name=Slate updates
NoDisplay=true
Exec=${argument(bun)} ${argument(script)} %u
MimeType=x-scheme-handler/${HELPER_LINK};
`;
};
