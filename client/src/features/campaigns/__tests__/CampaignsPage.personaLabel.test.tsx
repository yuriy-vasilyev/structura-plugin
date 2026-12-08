/**
 * Campaigns list — the persona named on a campaign card.
 *
 * Regression net for 2026-12-08 (dataforseo.com, reported against the
 * customer portal; the same shape was here): a site with one bound voice
 * showed "Random persona" on its campaign, as if there were several to
 * rotate through.
 *
 * Renders the REAL page with the REAL persona queries against a mocked
 * `apiFetch`, so the membership read is part of what is under test.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";

const h = vi.hoisted(() => ({
  envelope: { personas: [], defaultPersonaId: null, memberPersonaIds: [] } as {
    personas: Array<{ id: string; name: string }>;
    defaultPersonaId: string | null;
    memberPersonaIds: string[];
  },
  campaigns: [] as unknown[],
}));

vi.mock("@wordpress/i18n", () => ({
  __: (text: string) => text,
  sprintf: (format: string, ...args: unknown[]) => {
    let i = 0;
    return format.replace(/%(\d+\$)?[sd]/g, () => String(args[i++]));
  },
}));

vi.mock("@wordpress/api-fetch", () => ({
  default: async ({ path }: { path: string }) => {
    if (path === "/structura/v1/personas") return h.envelope;
    if (path === "/structura/v1/scheduler/campaigns") return h.campaigns;
    return [];
  },
}));

vi.mock("@/features/settings/api/useLicense", () => ({
  useLicense: () => ({
    hasUsableLicense: true,
    hasWorkspace: true,
    isLicensed: true,
    isPaidLicense: true,
    plan: "cloud",
    maxCampaigns: null,
  }),
}));

vi.mock("@/features/settings/api/useAiConnections", () => ({
  useAiConnections: () => ({ activeProviders: [], textProviders: [], imageProviders: [] }),
}));

vi.mock("@/features/ai-engine/api/useAvailableModelsQuery", () => ({
  useAvailableModelsQuery: () => ({ data: { text: [], image: [], defaults: {} } }),
}));

import { CampaignsPage } from "../routes/CampaignsPage";

const campaign = (personaId: string) => ({
  id: 42,
  status: "active",
  identity: { name: "Weekly Digest", objective: "", campaignMode: "traffic_magnet" },
  intelligence: {
    textProvider: "gemini",
    imageProvider: "gemini",
    personaId,
    language: "en_US",
    postLength: 1200,
    replaceLongDashes: false,
    disableEmojis: false,
    seoRules: {},
  },
  structure: {
    enabledBlocks: [],
    featuredImage: true,
    bodyImages: true,
    disclosure: { enabled: false, text: "" },
    postStatus: "publish",
  },
  taxonomy: {
    categories: { mode: "auto", list: [] },
    tags: { mode: "auto", list: [] },
  },
  schedule: {
    cron: "0 9 * * 1",
    endCondition: { type: "infinite", value: 0 },
    pregenerationEnabled: true,
  },
  stats: { postsPublished: 7, nextRun: "2026-04-29T09:00:00.000Z" },
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CampaignsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  h.envelope = { personas: [], defaultPersonaId: null, memberPersonaIds: [] };
  h.campaigns = [campaign("random")];
});

describe("CampaignsPage — persona named on a campaign card", () => {
  it("names the site's one voice on a campaign set to random", async () => {
    h.envelope.personas = [
      { id: "p-mine", name: "The Analytical API Strategist" },
      { id: "p-house", name: "House voice" },
    ];
    h.envelope.memberPersonaIds = ["p-mine"];

    renderPage();

    expect(await screen.findByText("The Analytical API Strategist")).toBeInTheDocument();
    expect(screen.queryByText("Random persona")).not.toBeInTheDocument();
  });

  it("still says Random persona when two voices write for the site", async () => {
    h.envelope.personas = [
      { id: "p-mine", name: "The Analytical API Strategist" },
      { id: "p-house", name: "House voice" },
    ];
    h.envelope.memberPersonaIds = ["p-mine", "p-house"];

    renderPage();

    expect(await screen.findByText("Random persona")).toBeInTheDocument();
    expect(screen.queryByText("The Analytical API Strategist")).not.toBeInTheDocument();
  });
});
