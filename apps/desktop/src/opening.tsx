import type { Snapshot } from "@mira/contract/api";
import { useEffect, useState } from "react";
import { Bar } from "./bar.tsx";
import { HERO, HERO_TITLE } from "./home-list.tsx";
import { ROW } from "./list-rows.tsx";
import { Panes } from "./panes.tsx";
import type { Screen } from "./screen-icon.tsx";
import { TITLE } from "./task-story.tsx";
import { skyAt } from "./world/sky.ts";
import { SCENE, WORLD, WORLD_TOP } from "./world/world.tsx";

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
export function Opening({ screen, now }: { screen: Screen; now: number }) {
	return (
		<>
			<Announced />
			{screen === "world" ? <WorldToCome now={now} /> : <ListToCome screen={screen} />}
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
						<span className="row-span-2 size-6.5 rounded-sm bg-hover" />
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
						<span className="size-6.5 rounded-sm bg-hover" />
						<span className="text-soft">{name}</span>
					</li>
				))}
			</ul>
		</>
	);
}

// Only the sky: what stands below it depends on the tasks.
function WorldToCome({ now }: { now: number }) {
	return (
		<div className={WORLD} data-full="island" inert>
			<header className={WORLD_TOP}>
				<h1>
					<Bar className="w-48" />
				</h1>
				<p>
					<Bar className="w-80" />
				</p>
			</header>
			<div className={SCENE} data-sky={skyAt(now).name} />
		</div>
	);
}
