import { Component, type ReactNode } from "react";

type Props = {
	// Says what hit a problem.
	heading: ReactNode;
	children: ReactNode;
};

// Keeps a rendering error to its children: without it, React takes the whole window down. React logs the error.
export class CrashGuard extends Component<Props, { hasCrashed: boolean }> {
	override state = { hasCrashed: false };

	static getDerivedStateFromError() {
		return { hasCrashed: true };
	}

	override render() {
		if (!this.state.hasCrashed) {
			return this.props.children;
		}

		return (
			<div className="grid justify-items-start gap-3" role="alert">
				{this.props.heading}
				{/* Only this part starts over: reloading the window would start another core. */}
				<button
					type="button"
					className="min-h-8 rounded-md border border-line bg-panel px-3.5 py-1 hover:bg-hover"
					onClick={() => this.setState({ hasCrashed: false })}
				>
					Reload
				</button>
			</div>
		);
	}
}
