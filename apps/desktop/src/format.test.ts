import { describe, expect, it } from "vite-plus/test";
import { usd } from "./format.ts";

describe("usd", () => {
	it("groups the thousands, and always has cents", () => {
		expect([0, 4.2, 91646.7].map(usd)).toEqual(["$0.00", "$4.20", "$91,646.70"]);
	});
});
