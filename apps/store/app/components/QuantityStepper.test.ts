import { mountSuspended } from "@nuxt/test-utils/runtime";
import { describe, expect, it } from "vitest";
import QuantityStepper from "./QuantityStepper.vue";

async function mountStepper(modelValue: number, max = 10) {
  const wrapper = await mountSuspended(QuantityStepper, {
    props: {
      modelValue,
      max,
      "onUpdate:modelValue": (value: number) => wrapper.setProps({ modelValue: value }),
    },
  });
  return wrapper;
}

const decrease = (wrapper: Awaited<ReturnType<typeof mountStepper>>) =>
  wrapper.find("button[aria-label='Decrease quantity']");
const increase = (wrapper: Awaited<ReturnType<typeof mountStepper>>) =>
  wrapper.find("button[aria-label='Increase quantity']");
const input = (wrapper: Awaited<ReturnType<typeof mountStepper>>) =>
  wrapper.find<HTMLInputElement>("input");

describe("QuantityStepper", () => {
  it("steps the quantity up and down", async () => {
    const wrapper = await mountStepper(2);

    await increase(wrapper).trigger("click");
    expect(input(wrapper).element.value).toBe("3");

    await decrease(wrapper).trigger("click");
    await decrease(wrapper).trigger("click");
    expect(input(wrapper).element.value).toBe("1");
  });

  it("can't go below 1 or above what's available", async () => {
    const atMin = await mountStepper(1, 3);
    expect(decrease(atMin).attributes("disabled")).toBeDefined();
    expect(increase(atMin).attributes("disabled")).toBeUndefined();

    const atMax = await mountStepper(3, 3);
    expect(increase(atMax).attributes("disabled")).toBeDefined();
  });

  it("keeps a typed quantity within 1 and what's available", async () => {
    const wrapper = await mountStepper(1, 5);

    await input(wrapper).setValue("9");
    await input(wrapper).trigger("change");
    expect(wrapper.props("modelValue")).toBe(5);

    await input(wrapper).setValue("0");
    await input(wrapper).trigger("change");
    expect(wrapper.props("modelValue")).toBe(1);
  });

  it("labels the number field for screen readers", async () => {
    const wrapper = await mountStepper(1);

    expect(input(wrapper).attributes("aria-label")).toBe("Quantity");
  });
});
