/**
 * The Key takeaways rule (specs/key-takeaways.md §9): on for a new campaign
 * on a paid plan, off where the plan does not have it. The real defaults and
 * helpers run; nothing is mocked.
 */
import { describe, expect, it } from "vitest";
import { getCampaignFormDataForLicense } from "../helpers";

describe("key takeaways defaults", () => {
  it.each([
    ["paid", { isPaidLicense: true, isLicensed: true }, true],
    ["free", { isPaidLicense: false, isLicensed: true }, false],
    ["anonymous", { isPaidLicense: false, isLicensed: false }, false],
  ])("a new %s campaign starts with the rule at the plan's default", (_plan, license, expected) => {
    const { seoRules } = getCampaignFormDataForLicense(license).intelligence;
    expect(seoRules.include_key_takeaways).toBe(expected);
    expect(seoRules.include_action_steps).toBe(expected);
  });
});
