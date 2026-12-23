export type Sky = { name: "night" | "dawn" | "day" | "dusk"; left: number; top: number };

// ponytail: fixed hours, near enough in every season. Work out the sunset once Mira knows where it is.
const SUNRISE = 7.5;
const SUNSET = 18.2;

// The light outside at that moment, with the sun or the moon on its way across, in percent of the scene.
export function skyAt(moment: number): Sky {
	const date = new Date(moment);
	const hour = date.getHours() + date.getMinutes() / 60;
	const name = nameAt(hour);
	const part =
		name === "night"
			? ((hour + 24 - SUNSET) % 24) / (24 - SUNSET + SUNRISE)
			: (hour - SUNRISE) / (SUNSET - SUNRISE);

	return { name, left: 6 + part * 86, top: 26 - Math.sin(part * Math.PI) * 20 };
}

function nameAt(hour: number): Sky["name"] {
	if (hour < SUNRISE || hour >= SUNSET) {
		return "night";
	}

	if (hour < 9) {
		return "dawn";
	}

	return hour >= 16.7 ? "dusk" : "day";
}
