import type { Snapshot } from "@mira/contract/api";
import { useEffect, useState } from "react";
import { Bar, TO_COME } from "./bar.tsx";
import { HERO, HERO_TITLE } from "./home-list.tsx";
import { ROW } from "./list-rows.tsx";
import { Panes } from "./panes.tsx";
import type { Screen } from "./screen-icon.tsx";
import { TITLE } from "./task-story.tsx";
import { PICTURE, WORLD, WORLD_TOP } from "./world/world.tsx";

// How long the logs wait for GitHub before they show alone.
const WAIT_MS = 2_000;

// Whether to wait for GitHub's first answer, which corrects what the logs say. Once over, it never comes back.
export function useOpening(snapshot: Snapshot | undefined): boolean {
	const [isOver, setOver] = useState(false);
	const hasLogs = snapshot !== undefined;

	if (!isOver && hasLogs && snapshot.github.answeredAt !== null) {
		setOver(true);
	}

	// Mira asks GitHub when it first reads the logs.
	useEffect(() => {
		if (!hasLogs) {
			return;
		}

		const timer = setTimeout(() => setOver(true), WAIT_MS);

		return () => clearTimeout(timer);
	}, [hasLogs]);

	return !isOver;
}

// The screen to come, without anything it doesn't know yet.
export function Opening({ screen }: { screen: Screen }) {
	return (
		<>
			<Announced />
			{screen === "world" ? <WorldToCome /> : <ListToCome screen={screen} />}
		</>
	);
}

// A screen reader only speaks what changes in a status that is already there.
function Announced() {
	const [text, setText] = useState("");

	useEffect(() => setText("Mira is loading"), []);

	return (
		<p role="status" className="sr-only">
			{text}
		</p>
	);
}

function ListToCome({ screen }: { screen: "home" | "history" }) {
	return (
		<Panes
			inert
			opened={undefined}
			isReading={false}
			onOpen={() => {}}
			list={() => (screen === "home" ? <HomeToCome /> : <HistoryToCome />)}
		>
			{() => (screen === "home" ? <TaskToCome /> : <CostsToCome />)}
		</Panes>
	);
}

function TaskToCome() {
	return (
		<div className="mx-auto grid w-full max-w-[780px] gap-2">
			<p className="flex h-6.5 items-center">
				<Bar className="w-40" />
			</p>
			<p className={TITLE}>
				<Bar className="w-100" />
			</p>
			<p>
				<Bar className="w-56" />
			</p>
			<div className="mt-5 grid text-md leading-[1.6]">
				<Bar className="w-full" />
				<Bar className="w-11/12" />
				<Bar className="w-3/5" />
			</div>
		</div>
	);
}

function CostsToCome() {
	return (
		<div className="mx-auto w-full max-w-[780px]">
			<p>
				<Bar className="w-44" />
			</p>
			<p className="text-[54px] leading-[1.1]">
				<Bar className="w-48" />
			</p>
		</div>
	);
}

function HomeToCome() {
	return (
		<>
			<header className={HERO}>
				<p className={HERO_TITLE}>
					<Bar className="w-48" />
				</p>
				<p className="mt-1 text-sm">
					<Bar className="w-36" />
				</p>
			</header>
			<ul>
				{["w-56", "w-64", "w-48"].map((width) => (
					<li key={width} className={`${ROW} py-2.5`}>
						<span className={`row-span-2 size-6.5 rounded-sm ${TO_COME}`} />
						<Bar className={width} />
						<span className="col-start-2 text-sm">
							<Bar className="w-32" />
						</span>
					</li>
				))}
			</ul>
		</>
	);
}

function HistoryToCome() {
	return (
		<>
			<h1 className="px-2.5 pt-3 pb-3.5 text-2xl font-semibold tracking-[-0.02em]">History</h1>
			<ul>
				{["Costs", "Results"].map((name) => (
					<li key={name} className={`${ROW} py-1.25`}>
						<span className={`size-6.5 rounded-sm ${TO_COME}`} />
						<span className="text-soft">{name}</span>
					</li>
				))}
			</ul>
		</>
	);
}

// The dark floor, and the shapes of what is under it, so the floor is as large as it will be. What stands on it depends on
// the tasks.
function WorldToCome() {
	return (
		<div className={WORLD} data-full="world" inert>
			<header className={WORLD_TOP}>
				<h1>
					<Bar className="w-48" />
				</h1>
			</header>
			<div className="grid grid-rows-[minmax(0,1fr)_auto] gap-2">
				<div className={PICTURE} />
				<div className="flex h-8.25 items-center gap-3">
					<span className={`h-full w-34 rounded-md ${TO_COME}`} />
					<span className="h-2 flex-1 rounded-[4px] bg-hatch" />
					<span className={`h-full w-13 rounded-md ${TO_COME}`} />
				</div>
			</div>
			<div className="grid gap-2" data-later>
				<div className="flex h-7.25 gap-1.5">
					{["w-56", "w-64", "w-44"].map((width) => (
						<span key={width} className={`${width} rounded-md ${TO_COME}`} />
					))}
				</div>
				<div className="grid h-44 content-start gap-3 rounded-lg border border-line bg-panel px-4 py-2.5">
					{["w-80", "w-64", "w-72"].map((width) => (
						<p key={width} className="grid grid-cols-[128px_minmax(0,1fr)] gap-3">
							<Bar className="w-20" />
							<Bar className={width} />
						</p>
					))}
				</div>
			</div>
		</div>
	);
}
