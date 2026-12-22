/**
 * GeneratePostPage — the Key takeaways switch (specs/key-takeaways.md §2).
 *
 * On by default for a paid site, next to FAQ and Action steps, and sent on
 * the `/post/generate` wire. Only the network edge (`@wordpress/api-fetch`)
 * and the settings / persona data hooks are mocked; the page, the form state
 * and the REAL mutation + flattenCampaign run.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";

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

vi.mock("@/features/settings", () => ({
  useLicense: () => ({ isPaidLicense: true, isLicensed: true, plan: "cloud" }),
  usePublicSiteProfile: () => ({ data: { language: "en-US" }, isLoading: false }),
  useAiConnections: () => ({
    activeProviders: [],
    textProviders: [],
    imageProviders: [],
    incompleteProviders: [],
    isProviderIncomplete: () => false,
    isLoading: false,
    isFetching: false,
  }),
  useDefaultProviders: () => ({
    defaultTextProvider: "gemini",
    defaultImageProvider: "gemini",
    availableProviders: ["gemini", "openai", "anthropic"],
    availableImageProviders: ["gemini", "openai"],
    incompleteProviders: [],
    isProviderIncomplete: () => false,
    hasExplicitDefaults: false,
    hasExplicitTextDefault: false,
    hasExplicitImageDefault: false,
    hasMultipleProviders: true,
    isAutoResolved: false,
    isFullyConfigured: true,
    isCloud: true,
  }),
}));

vi.mock("@/features/personas", () => {
  const personas = () => ({ data: [{ id: "p1", name: "House voice" }], isLoading: false });
  return { usePersonasQuery: personas, useSitePersonasQuery: personas };
});

vi.mock("@/hooks/useMagicSuggest", () => ({
  useMagicSuggest: () => ({ suggest: vi.fn(), isSuggesting: false }),
}));

vi.mock("@/features/ai-engine", () => ({
  useAiSettingsQuery: () => ({ data: {} }),
}));

vi.mock("@/features/settings/api/useVisualPresets", () => ({
  useVisualPresetsQuery: () => ({ data: { boundPresetId: "preset-1" }, isLoading: false }),
}));

import GeneratePostPage from "../routes/GeneratePostPage";

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/generate"]}>
        <Routes>
          <Route path="/generate" element={<GeneratePostPage />} />
          <Route path="*" element={<div>elsewhere</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

const toggle = (name: string) => screen.getByRole("switch", { name });

/** Fill a valid objective, submit, and return the sent SEO rules. */
const submitAndReadRules = async (): Promise<Record<string, unknown>> => {
  fireEvent.change(screen.getByPlaceholderText(/Write an in-depth guide/), {
    target: { value: "How to choose the right grind size for pour-over coffee." },
  });
  fireEvent.click(screen.getByRole("button", { name: /Generate Now/ }));

  let rules: Record<string, unknown> = {};
  await waitFor(() => {
    const call = apiFetchMock.mock.calls.find(
      (c) => (c[0] as { path?: string }).path === "/structura/v1/post/generate"
    );
    expect(call).toBeDefined();
    const data = (call?.[0] as { data?: { seo_optimization_rules?: Record<string, unknown> } }).data;
    rules = data?.seo_optimization_rules ?? {};
  });
  return rules;
};

beforeEach(() => {
  apiFetchMock.mockReset();
  apiFetchMock.mockImplementation(async (opts: { path?: string }) => {
    if (opts.path === "/structura/v1/post/generate") {
      return { success: true, run_id: "run-1" };
    }
    return {};
  });
});

describe("GeneratePostPage — Key takeaways", () => {
  it("is on by default, right after Action steps, and sent on", async () => {
    renderPage();

    expect(toggle("Key takeaways")).toHaveAttribute("aria-checked", "true");
    expect(toggle("Key takeaways")).toBeEnabled();
    const switches = screen.getAllByRole("switch");
    expect(switches.indexOf(toggle("Key takeaways"))).toBe(
      switches.indexOf(toggle("Action steps")) + 1
    );

    expect((await submitAndReadRules()).include_key_takeaways).toBe(true);
  });

  it("is sent off once turned off, and leaves the other rules alone", async () => {
    renderPage();

    fireEvent.click(toggle("Key takeaways"));
    expect(toggle("Key takeaways")).toHaveAttribute("aria-checked", "false");
    expect(toggle("Action steps")).toHaveAttribute("aria-checked", "true");

    const rules = await submitAndReadRules();
    expect(rules.include_key_takeaways).toBe(false);
    expect(rules.include_action_steps).toBe(true);
  });
});
