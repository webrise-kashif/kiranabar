import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./Button";

// Tailwind v4 no longer gives buttons a pointer cursor, so it's set
// explicitly. jsdom can't hover, so the classes are what's checkable here.
describe("Button", () => {
  it.each(["primary", "secondary", "danger"] as const)(
    "shows the pointer cursor on a %s button",
    (variant) => {
      render(<Button variant={variant}>Archive</Button>);

      expect(screen.getByRole("button", { name: "Archive" })).toHaveClass("cursor-pointer");
    },
  );

  it('is regular size by default, and compact with size="sm"', () => {
    render(
      <>
        <Button>Save</Button>
        <Button size="sm">Archive</Button>
      </>,
    );

    expect(screen.getByRole("button", { name: "Save" })).toHaveClass("px-3", "py-2", "text-sm");
    const small = screen.getByRole("button", { name: "Archive" });
    expect(small).toHaveClass("px-2.5", "py-1", "text-xs");
    expect(small).not.toHaveClass("px-3", "py-2", "text-sm");
  });

  it("keeps the not-allowed cursor when disabled", () => {
    render(<Button disabled>Save</Button>);

    expect(screen.getByRole("button", { name: "Save" })).toHaveClass("disabled:cursor-not-allowed");
  });
});
