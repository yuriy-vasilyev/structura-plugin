import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Button } from "../Button";

/**
 * The link variant's own `p-0` used to lose to the size's `px-* py-*`, so a
 * link button was indented like a filled one and did not line up with the
 * text above it (billing page, 2026-12-08).
 */
describe("Button link variant", () => {
  it.each(["sm", "md", "lg"] as const)("has no padding at size %s", (size) => {
    render(
      <Button variant="link" size={size}>
        Change site count
      </Button>
    );
    const button = screen.getByRole("button", { name: "Change site count" });
    expect(button).toHaveClass("p-0");
    expect(button.className).not.toMatch(/(^|\s)p[xy]-/);
  });

  it("has no padding when it renders a link", () => {
    render(
      <Button variant="link" href="/billing">
        Back to billing
      </Button>
    );
    const link = screen.getByRole("link", { name: "Back to billing" });
    expect(link).toHaveClass("p-0");
    expect(link.className).not.toMatch(/(^|\s)p[xy]-/);
  });

  it("lets a caller add its own padding", () => {
    render(
      <Button variant="link" className="px-2">
        More
      </Button>
    );
    expect(screen.getByRole("button", { name: "More" })).toHaveClass("px-2");
  });

  it("keeps the size's padding on a filled button", () => {
    render(<Button size="sm">Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).toHaveClass("px-3", "py-1.5");
  });
});
