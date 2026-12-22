/**
 * Campaign editors — the Key takeaways rule (specs/key-takeaways.md §2, §9.1).
 *
 * On for a new campaign; off for a campaign saved before the rule existed,
 * whose stored rules have no key for it. Opening and saving such a campaign
 * must not switch the rule on, so the defaults of a new campaign may never be
 * merged into a loaded one. The switch sits in SEO Directives next to FAQ and
 * Action steps, listed from the plugin registry
 * (`/structura/v1/settings/seo-rules`).
 *
 * Only the network edge (`@wordpress/api-fetch`) and the settings / persona
 * data hooks are mocked; the pages, the form context, the draft store and the
 * REAL mutations + flattenCampaign run.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import { ToastProvider } from "@structura/ui";
import type { Campaign } from "../types";

vi.mock("@wordpress/i18n", () => ({
  __: (t: string) => t,
  _x: (t: string) => t,
  _n: (single: string, plural: string, n: number) => (n === 1 ? single : plural),
  sprintf: (format: string, ...args: unknown[]) => {
    let i = 0;
    return format.replace(/%(\d+\$)?[sd]/g, () => String(args[i++]));
  },
}));

const apiFetchMock = vi.fn();
vi.mock("@wordpress/api-fetch", () => ({
  default: (...args: unknown[]) => apiFetchMock(...args),
}));

const h = vi.hoisted(() => ({
  license: { isPaidLicense: true, isLicensed: true, plan: "byok" } as Record<string, unknown>,
}));

/** The rules as `SEO_Rules_Registry::get_all()` serves them, in its order. */
const REGISTRY = vi.hoisted(() => ({
  include_faq_section: { label: "Include FAQ section", description: "FAQ.", plan: "byok" },
  include_action_steps: { label: "Include action steps", description: "Steps.", plan: "byok" },
  include_key_takeaways: {
    label: "Include key takeaways",
    description: "Add a short Key takeaways list after the introduction.",
    plan: "byok",
  },
  outbound_link_authority: { label: "Outbound link authority", description: "Links.", plan: "byok" },
}));

// The campaign query reads the license from its own module path.
vi.mock("@/features/settings/api/useLicense", () => ({
  useLicense: () => ({ ...h.license, hasUsableLicense: true, hasWorkspace: true }),
}));

vi.mock("@/features/settings", () => ({
  useLicense: () => ({ ...h.license, hasUsableLicense: true, hasWorkspace: true }),
  usePublicSiteProfile: () => ({ data: { language: "en-US" }, isLoading: false }),
  useSeoRules: () => ({ rules: REGISTRY, isLoading: false }),
  useAiConnections: () => ({ textProviders: ["openai"] }),
  useDefaultProviders: () => ({
    defaultTextProvider: "openai",
    defaultImageProvider: "openai",
    availableProviders: ["openai"],
    availableImageProviders: ["openai"],
    incompleteProviders: [],
    isProviderIncomplete: () => false,
    hasExplicitDefaults: true,
    hasMultipleProviders: false,
    isFullyConfigured: true,
    isCloud: false,
  }),
}));

vi.mock("@/features/personas", () => {
  const personas = () => ({ data: [{ id: "p1", name: "House voice" }], isLoading: false });
  return { usePersonasQuery: personas, useSitePersonasQuery: personas };
});

vi.mock("@/features/ai-engine", () => ({ useAiSettingsQuery: () => ({ data: {} }) }));
vi.mock("@/features/ai-engine/api/useAvailableModelsQuery", () => ({
  useAvailableModelsQuery: () => ({ data: undefined }),
}));
vi.mock("@/features/settings/api/useVisualPresets", () => ({
  useVisualPresetsQuery: () => ({ data: { boundPresetId: "preset-1" }, isLoading: false }),
}));

import CreateCampaignPage from "../routes/CreateCampaignPage";
import EditCampaignPage from "../routes/EditCampaignPage";
import { useCampaignDraftStore } from "../context/draftStore";

/** A campaign saved before Key takeaways existed: its rules lack the key. */
const RULES_BEFORE = {
  include_faq_section: true,
  include_action_steps: true,
  include_statistics: true,
  internal_link_optimization: true,
  outbound_link_authority: true,
  references_list: false,
  eeat_signals: true,
  entity_coverage: true,
};

const storedCampaign = (seoRules: Record<string, boolean>): Campaign => ({
  id: 42,
  status: "active",
  identity: {
    name: "Sleep on shifts",
    objective: "Help shift workers sleep better with practical, research-backed routines.",
    campaignMode: "traffic_magnet",
  },
  intelligence: {
    textProvider: "openai",
    imageProvider: "openai",
    personaId: "p1",
    language: "en",
    postLength: 1200,
    replaceLongDashes: true,
    disableEmojis: true,
    seoRules: seoRules as Campaign["intelligence"]["seoRules"],
  },
  structure: {
    enabledBlocks: ["core/paragraph", "core/heading"],
    featuredImage: false,
    bodyImages: false,
    disclosure: { enabled: false, text: "" },
    postStatus: "draft",
  },
  taxonomy: {
    categories: { mode: "auto", list: [] },
    tags: { mode: "auto", list: [] },
  },
  schedule: {
    cron: "0 9 * * 1",
    endCondition: { type: "infinite", value: 0 },
    pregenerationEnabled: false,
  },
  stats: { postsPublished: 0, nextRun: "2026-12-28T09:00:00.000Z" },
});

let stored: Campaign;

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/campaigns/new" element={<CreateCampaignPage />} />
            <Route path="/campaigns/:id/edit" element={<EditCampaignPage />} />
            <Route path="*" element={<div>elsewhere</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );

/** Open Advanced Settings, then its SEO Directives group. */
const openSeoDirectives = async () => {
  fireEvent.click(await screen.findByRole("button", { name: /Advanced Settings/ }));
  fireEvent.click(screen.getByRole("button", { name: /SEO Directives/ }));
};

const toggle = () => screen.getByRole("switch", { name: "Include key takeaways" });

/** The SEO rules of the campaign the page sent with `method`. */
const sentRules = async (method: "PUT" | "POST"): Promise<Record<string, unknown>> => {
  let rules: Record<string, unknown> = {};
  await waitFor(() => {
    const call = apiFetchMock.mock.calls.find(
      ([o]) =>
        (o as { method?: string }).method === method &&
        /\/scheduler\/campaign(\/|$)/.test((o as { path?: string }).path ?? "")
    );
    expect(call).toBeDefined();
    const data = (call?.[0] as { data?: { seo_optimization_rules?: Record<string, unknown> } }).data;
    rules = data?.seo_optimization_rules ?? {};
  });
  return rules;
};

beforeEach(() => {
  // Moving between steps scrolls to the top; jsdom has no scrolling.
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  h.license = { isPaidLicense: true, isLicensed: true, plan: "byok" };
  stored = storedCampaign(RULES_BEFORE);
  useCampaignDraftStore.getState().discardDraft();
  apiFetchMock.mockReset();
  apiFetchMock.mockImplementation(async (opts: { path?: string; method?: string }) => {
    if (opts.path === "/structura/v1/scheduler/campaigns") return [stored];
    if (opts.method === "PUT") return { success: true };
    return [];
  });
});

describe("Edit campaign — Key takeaways", () => {
  it("reads a campaign saved before the rule as off, and opening and saving it leaves the rules as they were", async () => {
    renderAt("/campaigns/42/edit");
    await openSeoDirectives();

    expect(toggle()).toHaveAttribute("aria-checked", "false");
    expect(toggle()).toBeEnabled();
    // FAQ, action steps and authority links are on; this one is not counted.
    expect(screen.getByRole("button", { name: "SEO Directives 3" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Save Changes/ }));
    expect(await sentRules("PUT")).toEqual(RULES_BEFORE);
  });

  it("saves it on once turned on, and reads it back on", async () => {
    renderAt("/campaigns/42/edit");
    await openSeoDirectives();

    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/ }));

    const saved = await sentRules("PUT");
    expect(saved).toEqual({ ...RULES_BEFORE, include_key_takeaways: true });

    cleanup();
    stored = storedCampaign(saved as Record<string, boolean>);
    renderAt("/campaigns/42/edit");
    await openSeoDirectives();
    expect(toggle()).toHaveAttribute("aria-checked", "true");
  });
});

describe("New campaign — Key takeaways", () => {
  it("starts on, next to Action steps, with its description", async () => {
    renderAt("/campaigns/new");
    await openSeoDirectives();

    expect(toggle()).toHaveAttribute("aria-checked", "true");
    expect(toggle()).toBeEnabled();
    // The description opens on the help icon next to the label.
    const help = screen.getByText("Include key takeaways", { selector: "span.truncate" }).nextElementSibling;
    fireEvent.mouseEnter(help as Element);
    expect(
      await screen.findByText("Add a short Key takeaways list after the introduction.")
    ).toBeInTheDocument();
    const switches = screen.getAllByRole("switch");
    expect(switches.indexOf(toggle())).toBe(
      switches.indexOf(screen.getByRole("switch", { name: "Include action steps" })) + 1
    );
  });

  it.each([
    ["left as it is", undefined, true],
    ["turned off", false, false],
  ])("launches with the rule on unless the owner turned it off (%s)", async (_case, choice, expected) => {
    renderAt("/campaigns/new");
    await openSeoDirectives();
    if (choice === false) fireEvent.click(toggle());

    act(() => {
      const draft = useCampaignDraftStore.getState();
      draft.updateForm("identity", {
        name: "Sleep on shifts",
        objective: "Help shift workers sleep better with practical, research-backed routines.",
      });
      draft.setActiveStep("summary");
    });
    fireEvent.click(await screen.findByRole("button", { name: "Launch Campaign" }));

    const rules = await sentRules("POST");
    expect(rules.include_key_takeaways).toBe(expected);
    expect(rules.include_action_steps).toBe(true);
  });

  it("is locked and off on a free plan", async () => {
    h.license = { isPaidLicense: false, isLicensed: true, plan: "free" };
    renderAt("/campaigns/new");
    await openSeoDirectives();

    expect(toggle()).toHaveAttribute("aria-checked", "false");
    expect(toggle()).toBeDisabled();
  });
});
