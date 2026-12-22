/**
 * The summary step lists Key takeaways among the features the owner can
 * switch (specs/key-takeaways.md §6): on, off, or locked without a paid plan.
 * A form whose rules lack the key reads as off. Only the settings and persona
 * data hooks are mocked; the step and the form context run.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

vi.mock("@wordpress/i18n", () => ({
  __: (t: string) => t,
  sprintf: (format: string) => format,
}));

const h = vi.hoisted(() => ({
  license: { isPaidLicense: true, isLicensed: true } as Record<string, unknown>,
}));

vi.mock("@/features/settings", () => ({
  useLicense: () => h.license,
  useDefaultProviders: () => ({ defaultTextProvider: "openai", defaultImageProvider: "openai" }),
}));
vi.mock("@/features/personas", () => ({ usePersonasQuery: () => ({ data: [] }) }));

import { SimpleStepSummary } from "../components/steps/SimpleStepSummary";
import { CampaignProvider } from "../context/CampaignContext";
import { getCampaignFormDataForLicense } from "../helpers";
import type { CampaignFormData } from "../types";

const renderRow = (
  license: { isPaidLicense: boolean; isLicensed: boolean },
  form: CampaignFormData = getCampaignFormDataForLicense(license)
) => {
  h.license = license;
  render(
    <CampaignProvider mode="campaign" initialData={form}>
      <SimpleStepSummary />
    </CampaignProvider>
  );
  return within(screen.getByText("Key takeaways").parentElement as HTMLElement);
};

const PAID = { isPaidLicense: true, isLicensed: true };

describe("SimpleStepSummary — Key takeaways", () => {
  it("reads on for a new paid campaign", () => {
    expect(renderRow(PAID).getByText("ON")).toBeInTheDocument();
  });

  it("reads off for rules saved without the key", () => {
    const form = getCampaignFormDataForLicense(PAID);
    const { include_key_takeaways: _absent, ...before } = form.intelligence.seoRules;
    const row = renderRow(PAID, { ...form, intelligence: { ...form.intelligence, seoRules: before } });
    expect(row.getByText("OFF")).toBeInTheDocument();
  });

  it("is locked without a paid plan", () => {
    const row = renderRow({ isPaidLicense: false, isLicensed: true });
    expect(row.queryByText("ON")).toBeNull();
    expect(row.queryByText("OFF")).toBeNull();
  });
});
