// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  API_HOST_STORAGE_KEY,
  extractSiteCustomApiHost,
  resetApiHostOverride,
  resolveDefaultApiHost,
  resolveEffectiveApiHost,
  saveApiHostOverride,
} from "./api-host";

afterEach(() => {
  window.localStorage.clear();
});

describe("server install API host resolution", () => {
  it("prioritizes VITE_NODE_API_HOST, then VITE_API_BASE_URL, then site custom_data, then window origin", () => {
    expect(
      resolveDefaultApiHost({
        env: {
          VITE_NODE_API_HOST: "https://node-api.example.com/",
          VITE_API_BASE_URL: "https://api.example.com",
        },
        customData: JSON.stringify({ api_host: "https://db-api.example.com" }),
        origin: "https://admin.example.com",
      })
    ).toBe("https://node-api.example.com");

    expect(
      resolveDefaultApiHost({
        env: { VITE_API_BASE_URL: "https://api.example.com///" },
        customData: JSON.stringify({ api_host: "https://db-api.example.com" }),
        origin: "https://admin.example.com",
      })
    ).toBe("https://api.example.com");

    expect(
      resolveDefaultApiHost({
        env: {},
        customData: JSON.stringify({ api_host: "https://db-api.example.com/" }),
        origin: "https://admin.example.com",
      })
    ).toBe("https://db-api.example.com");

    expect(
      resolveDefaultApiHost({
        env: {},
        customData: "",
        origin: "https://admin.example.com",
      })
    ).toBe("https://admin.example.com");
  });

  it("extracts api_host or node_api_host safely from invalid or object custom_data", () => {
    expect(extractSiteCustomApiHost("{invalid json")).toBe("");
    expect(
      extractSiteCustomApiHost({ node_api_host: "https://n.example.com/" })
    ).toBe("https://n.example.com");
  });

  it("uses localStorage override when set and falls back cleanly when cleared or reset", () => {
    const options = {
      env: { VITE_API_BASE_URL: "https://api.example.com" },
      origin: "https://admin.example.com",
    };

    expect(resolveEffectiveApiHost(options)).toBe("https://api.example.com");

    saveApiHostOverride("https://custom.example.com/");
    expect(window.localStorage.getItem(API_HOST_STORAGE_KEY)).toBe(
      "https://custom.example.com"
    );
    expect(resolveEffectiveApiHost(options)).toBe("https://custom.example.com");

    // Clearing the input removes override instead of locking to empty string
    saveApiHostOverride("   ");
    expect(window.localStorage.getItem(API_HOST_STORAGE_KEY)).toBeNull();
    expect(resolveEffectiveApiHost(options)).toBe("https://api.example.com");

    saveApiHostOverride("https://temp.example.com");
    resetApiHostOverride();
    expect(resolveEffectiveApiHost(options)).toBe("https://api.example.com");
  });
});
