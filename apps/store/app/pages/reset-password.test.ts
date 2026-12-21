import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes, requestedUrls } from "../test/mock-fetch";
import ResetPasswordPage from "./reset-password.vue";

const TOKEN = "a1b2c3".repeat(10);

async function mountPage(path = `/reset-password?token=${TOKEN}`) {
  const wrapper = await mountSuspended(ResetPasswordPage, { route: path });
  await flushPromises();
  return wrapper;
}

async function submit(wrapper: VueWrapper, password: string) {
  await wrapper.get("#new-password").setValue(password);
  await wrapper.get("form").trigger("submit");
  await flushPromises();
}

describe("Reset password page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks for a new password, which can be shown while typing", async () => {
    mockFetchRoutes({});
    const wrapper = await mountPage();

    expect(wrapper.get("h1").text()).toBe("Choose a new password");
    const input = wrapper.get("#new-password");
    expect(input.attributes("type")).toBe("password");
    expect(input.attributes("autocomplete")).toBe("new-password");

    await wrapper.get("button[aria-controls=new-password]").trigger("click");

    expect(wrapper.get("#new-password").attributes("type")).toBe("text");
  });

  it("sets it with the link's token, then invites the shopper to sign in", async () => {
    const fetchMock = mockFetchRoutes({
      "/auth/reset-password": () => jsonResponse({ data: { success: true } }),
    });
    const wrapper = await mountPage();

    await submit(wrapper, "a brand new password");

    const [call] = fetchMock.mock.calls.filter(([input]) =>
      String(input).endsWith("/auth/reset-password"),
    );
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({
      token: TOKEN,
      password: "a brand new password",
    });
    expect(wrapper.get("[role=status]").text()).toContain("Your password has been changed");
    expect(wrapper.get("a[href='/account']").text()).toBe("Sign in");
    expect(wrapper.find("form").exists()).toBe(false);
  });

  it("holds the new password to the registration rules, sending nothing", async () => {
    const fetchMock = mockFetchRoutes({});
    const wrapper = await mountPage();

    await submit(wrapper, "short");

    expect(wrapper.text()).toContain("Password must be at least 8 characters");
    expect(requestedUrls(fetchMock, "/auth/reset-password")).toHaveLength(0);
  });

  it("says when the link has expired or was used, offering a new one", async () => {
    const message = "This reset link has expired or was already used. Ask for a new one.";
    mockFetchRoutes({
      "/auth/reset-password": () => jsonResponse({ error: { code: "BAD_REQUEST", message } }, 400),
    });
    const wrapper = await mountPage();

    await submit(wrapper, "a brand new password");

    expect(wrapper.get("[role=alert]").text()).toContain(message);
    expect(wrapper.get("[role=alert] a[href='/forgot-password']").text()).toBe("Get a new link");
  });

  it("explains a link without its token, offering a new one", async () => {
    mockFetchRoutes({});
    const wrapper = await mountPage("/reset-password");

    expect(wrapper.find("form").exists()).toBe(false);
    expect(wrapper.text()).toContain("This reset link is incomplete");
    expect(wrapper.get("a[href='/forgot-password']").text()).toBe("Get a new link");
  });
});
