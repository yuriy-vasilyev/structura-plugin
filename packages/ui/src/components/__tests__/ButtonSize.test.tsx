import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Button } from "../Button";

/**
 * The default button was 42px tall, and 44px wherever a screen forced the
 * touch target on computers too (2026-12-17). It is 38px now and takes the
 * touch target on phones by itself. The heights are measured in a browser by
 * `web/e2e/first-article.spec.ts`.
 */
describe("Button default size", () => {
  it.each(["primary", "accent", "secondary", "danger", "dangerGhost", "transparent", "white"] as const)(
    "grows to the touch target on phones only (%s)",
    (variant) => {
      render(<Button variant={variant}>Save</Button>);
      const button = screen.getByRole("button", { name: "Save" });
      expect(button).toHaveClass("px-4", "py-2", "max-sm:min-h-11");
      expect(button).not.toHaveClass("min-h-11");
    }
  );

  it("leaves a link button at the height of its text", () => {
    render(<Button variant="link">Back</Button>);
    expect(screen.getByRole("button", { name: "Back" })).not.toHaveClass("max-sm:min-h-11");
  });

  it("lets a caller set a height and keeps the phone height", () => {
    render(<Button className="min-h-[42px]">Add</Button>);
    expect(screen.getByRole("button", { name: "Add" })).toHaveClass("min-h-[42px]", "max-sm:min-h-11");
  });
});
