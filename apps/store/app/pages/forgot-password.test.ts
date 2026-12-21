import { mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes, requestedUrls } from "../test/mock-fetch";
import ForgotPasswordPage from "./forgot-password.vue";

async function mountPage() {
  const wrapper = await mountSuspended(ForgotPasswordPage, { route: "/forgot-password" });
  await flushPromises();
  return wrapper;
}

async function submit(wrapper: VueWrapper, email: string) {
  await wrapper.get("input[type=email]").setValue(email);
  await wrapper.get("form").trigger("submit");
  await flushPromises();
}

describe("Forgot password page", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks for the account's email", async () => {
    mockFetchRoutes({});
    const wrapper = await mountPage();

    expect(wrapper.get("h1").text()).toBe("Forgot your password?");
    expect(wrapper.get("button[type=submit]").text()).toBe("Send reset link");
    expect(wrapper.find("a[href='/account']").exists()).toBe(true);
  });

  it("sends the email (normalized), then says to check the inbox", async () => {
    const fetchMock = mockFetchRoutes({
      "/auth/forgot-password": () => jsonResponse({ data: { success: true } }),
    });
    const wrapper = await mountPage();

    await submit(wrapper, "  Ayesha@Example.com ");

    const [call] = fetchMock.mock.calls.filter(([input]) =>
      String(input).endsWith("/auth/forgot-password"),
    );
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ email: "ayesha@example.com" });
    const status = wrapper.get("[role=status]").text();
    expect(status).toContain("ayesha@example.com");
    expect(status).toContain("If there's an account with this email");
    expect(status).toContain("1 hour");
    expect(wrapper.find("form").exists()).toBe(false);
  });

  it("checks the email before sending anything", async () => {
    const fetchMock = mockFetchRoutes({});
    const wrapper = await mountPage();

    await submit(wrapper, "ayesha");

    expect(wrapper.text()).toContain("Enter a valid email address");
    expect(requestedUrls(fetchMock, "/auth/forgot-password")).toHaveLength(0);
  });

  it("says so when the request fails", async () => {
    mockFetchRoutes({
      "/auth/forgot-password": () =>
        jsonResponse({ error: { code: "INTERNAL", message: "Something went wrong" } }, 500),
    });
    const wrapper = await mountPage();

    await submit(wrapper, "ayesha@example.com");

    expect(wrapper.get("[role=alert]").text()).toContain("Something went wrong");
    expect(wrapper.find("form").exists()).toBe(true);
  });
});
