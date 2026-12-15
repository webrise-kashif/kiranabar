import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { MoneyInput } from "./MoneyInput";

function Harness() {
  const [value, setValue] = useState("");
  return (
    <>
      <label htmlFor="price">Price</label>
      <MoneyInput id="price" value={value} onChange={setValue} placeholder="1500" />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe("MoneyInput", () => {
  it("shows the store currency inside the field, before the amount", () => {
    render(<Harness />);

    const input = screen.getByLabelText("Price");
    expect(input).toHaveAttribute("placeholder", "1500");
    // Read out with the field, so it's clear what the number is in.
    expect(input).toHaveAccessibleDescription("PKR");
    expect(screen.getByText("PKR")).toBeVisible();
  });

  it("reports what's typed, as an amount without the currency", async () => {
    render(<Harness />);

    await userEvent.setup().type(screen.getByLabelText("Price"), "1499.50");

    expect(screen.getByTestId("value")).toHaveTextContent("1499.50");
  });
});
