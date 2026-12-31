import type { OutsideWork, Snapshot, Try } from "@mira/contract/api";
import type { Task } from "@mira/core/tasks";
import logo from "../src-tauri/icons/icon.svg?no-inline";
import { Bar } from "./bar.tsx";
import { Find } from "./find.tsx";
import { count, usd } from "./format.ts";
import { outsideKey, waitsForYou } from "./outside-view.ts";
import { ITEM, Projects } from "./projects.tsx";
import { type Screen, SCREEN_NAMES, ScreenIcon, SCREENS } from "./screen-icon.tsx";
import { Shortcuts } from "./shortcuts.tsx";
import { StatusLine } from "./status-line.tsx";
import { costOn, dailyLimits, startedOn } from "./task-view.ts";

type Props = {
	screen: Screen;
	onScreen: (screen: Screen) => void;
	onTask: (task: Task) => void;
	onOutside: (work: OutsideWork) => void;
	// These are of all projects, also the hidden ones.
	tries: Try[];
	tasks: Task[];
	projects: string[];
	hidden: string[];
	// The keys of what is snoozed.
	asleep: ReadonlySet<string>;
	onHide: (project: string) => void;
	onShow: (project: string) => void;
	// Undefined while Mira opens.
	snapshot: Snapshot | undefined;
	project: string | null;
	onProject: (project: string | null) => void;
	// The project whose page covers the screen.
	about: string | undefined;
	onAbout: (project: string) => void;
	colours: ReadonlyMap<string, string>;
	now: number;
};

export function Sidebar({
	screen,
	onScreen,
	onTask,
	onOutside,
	tries,
	tasks,
	projects,
	hidden,
	asleep,
	onHide,
	onShow,
	snapshot,
	project,
	onProject,
	about,
	onAbout,
	colours,
	now,
}: Props) {
	const outside = snapshot?.outside ?? [];
	const byName = [...projects].sort();
	const waiting = [
		...tasks.filter(({ key, latest }) => latest.needsYou && !asleep.has(key)),
		...outside.filter((work) => waitsForYou(work) && !asleep.has(outsideKey(work))),
	];
	const isShown = (name: string) => !hidden.includes(name);
	const waitingIn = (name: string) => waiting.filter((item) => item.project === name).length;

	return (
		// The window's own buttons are above the logo.
		<aside
			className="flex flex-col gap-5.5 overflow-y-auto pt-8.5 pl-3 short:gap-3"
			data-tauri-drag-region
		>
			<div className="flex flex-none items-center" data-tauri-drag-region>
				<p
					className="flex flex-1 cursor-default items-center gap-2.5 px-1.5 text-lg font-semibold tracking-[-0.01em] select-none"
					data-tauri-drag-region
				>
					<img src={logo} alt="" className="pointer-events-none size-7" />
					Mira
				</p>
				<Shortcuts />
			</div>
			<Find
				tasks={tasks}
				outside={outside}
				projects={byName.filter(isShown)}
				colours={colours}
				onScreen={onScreen}
				onProject={onProject}
				onTask={onTask}
				onOutside={onOutside}
			/>
			<nav aria-label="Screens" className="grid flex-none gap-0.5">
				{SCREENS.map((name, index) => (
					<button
						key={name}
						type="button"
						className={`${ITEM} aria-[current]:bg-raised aria-[current]:text-ink aria-[current]:inset-ring aria-[current]:inset-ring-line`}
						aria-current={name === screen && about === undefined ? "page" : undefined}
						// `Screens` listens to these keys.
						aria-keyshortcuts={`Meta+${index + 1}`}
						title={`⌘${index + 1}`}
						onClick={() => onScreen(name)}
					>
						<ScreenIcon of={name} />
						{SCREEN_NAMES[name]}
						{name === "home" ? (
							<Waiting
								count={
									project === null
										? waiting.filter((item) => isShown(item.project)).length
										: waitingIn(project)
								}
							/>
						) : null}
					</button>
				))}
			</nav>
			<Projects
				projects={byName}
				hidden={hidden}
				onHide={onHide}
				onShow={onShow}
				project={project}
				onProject={onProject}
				about={about}
				onAbout={onAbout}
				waitingIn={waitingIn}
				colours={colours}
			/>
			{/* The factory's limit counts the hidden ones too. */}
			{snapshot === undefined ? (
				<TodayToCome />
			) : (
				<>
					<Today tries={tries} project={project} colours={colours} now={now} />
					<StatusLine facts={snapshot} now={now} />
				</>
			)}
		</aside>
	);
}

function Waiting({ count }: { count: number }) {
	return count === 0 ? null : (
		<span className="ml-auto min-w-5.5 rounded-full bg-you px-1.75 py-px text-center text-xs font-bold text-on-you">
			{count} <span className="sr-only">waiting</span>
		</span>
	);
}

type TodayProps = Pick<Props, "tries" | "project" | "colours" | "now">;

const CARD =
	"mt-auto grid flex-none grid-cols-1 gap-1.5 rounded-xl border border-line bg-page px-3.5 pt-3.25 pb-3.75 text-sm text-soft short:py-2.5";
const CARD_LINE = "flex justify-between whitespace-nowrap";
const AMOUNT =
	"flex flex-wrap items-baseline gap-x-1.5 text-xl leading-[1.2] font-medium tracking-[-0.02em] whitespace-nowrap text-ink data-[close=true]:text-warn";

// As tall as the card with limits, which the factory logs with each try, and the status line below it.
function TodayToCome() {
	return (
		<>
			<div className={CARD} aria-hidden="true">
				<p className={CARD_LINE}>Spent today</p>
				<p className={AMOUNT}>
					<Bar className="w-28" />
				</p>
				<div className="mb-1.5 h-2 rounded-[4px] bg-hatch short:hidden" />
				<p className={CARD_LINE}>Tries today</p>
				<div className="h-2 rounded-[3px] bg-hatch short:hidden" />
			</div>
			<div className="grid flex-none px-2.5 py-1.5 text-sm" aria-hidden="true">
				<Bar className="w-20" />
				<Bar className="w-32" />
			</div>
		</>
	);
}

// From here on, a limit is close.
const CLOSE = 0.8;

// The bars say again what the numbers say, so a short window does without them.
function Today({ tries, project, colours, now }: TodayProps) {
	const spent = costOn(tries, now);
	const limits = dailyLimits(tries, project);

	if (limits === undefined) {
		return (
			<div className={CARD}>
				<p className={CARD_LINE}>Spent today</p>
				<p className={AMOUNT}>{usd(spent)}</p>
			</div>
		);
	}

	const started = startedOn(tries, now);

	return (
		<div className={CARD}>
			<p className={CARD_LINE}>Spent today</p>
			<p className={AMOUNT} data-close={spent >= limits.usd * CLOSE}>
				{usd(spent)}{" "}
				<small className="text-xs font-normal tracking-normal text-soft">
					of ${count(limits.usd)}
				</small>
			</p>
			<div
				className="mb-1.5 flex h-2 gap-0.5 overflow-hidden rounded-[4px] bg-hatch short:hidden"
				aria-hidden="true"
			>
				{[...colours].map(([name, colour]) => {
					const cost = costOn(
						tries.filter((aTry) => aTry.project === name),
						now,
					);

					return cost === 0 ? null : (
						// The width and the project's colour are data, not state.
						<i
							key={name}
							className="flex-none"
							style={{
								inlineSize: `${(cost / limits.usd) * 100}%`,
								background: `var(--${colour})`,
							}}
						/>
					);
				})}
			</div>
			<p
				className={`${CARD_LINE} data-[close=true]:text-warn`}
				data-close={started >= limits.tries * CLOSE}
			>
				<span>Tries today</span>{" "}
				<span>
					{count(started)} of {count(limits.tries)}
				</span>
			</p>
			<Tries started={started} limit={limits.tries} />
		</div>
	);
}

// More would be too thin to count.
const PIPS = 24;

function Tries({ started, limit }: { started: number; limit: number }) {
	if (limit > PIPS) {
		return (
			<div className="h-2 overflow-hidden rounded-[3px] bg-hatch short:hidden" aria-hidden="true">
				{/* The width is data, not state. */}
				<div className="h-full bg-ink" style={{ inlineSize: `${(started / limit) * 100}%` }} />
			</div>
		);
	}

	return (
		<div className="flex gap-0.75 short:hidden" aria-hidden="true">
			{Array.from({ length: limit }, (_, index) => (
				<i
					key={index}
					className={`h-2 flex-1 rounded-[3px] ${index < started ? "bg-ink" : "bg-hatch"}`}
				/>
			))}
		</div>
	);
}
