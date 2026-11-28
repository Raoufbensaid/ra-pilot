import { describe, expect, it } from "vitest";
import { activateApp } from "../src/activation";

function fakeClient(error: unknown = null) {
  const calls: { schema: string; fn: string; args: unknown }[] = [];
  return {
    calls,
    schema(schema: string) {
      return {
        rpc: async (fn: string, args: unknown) => {
          calls.push({ schema, fn, args });
          return { error };
        },
      };
    },
  };
}

describe("activateApp", () => {
  it("appelle pilot.activate_app avec l'identifiant de l'app", async () => {
    const client = fakeClient();
    await expect(activateApp(client, "budget")).resolves.toBe(true);
    expect(client.calls).toEqual([
      { schema: "pilot", fn: "activate_app", args: { p_app: "budget" } },
    ]);
  });

  it("renvoie faux sans lever d'erreur si la base refuse", async () => {
    const client = fakeClient({ message: "unknown_app" });
    await expect(activateApp(client, "budget")).resolves.toBe(false);
  });
});
