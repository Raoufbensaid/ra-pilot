import { describe, expect, it } from "vitest";
import { authErrorMessage, isEmailNotConfirmed } from "../src/errors";

const t = (key: string) => key;

describe("authErrorMessage", () => {
  it("traduit les codes d'erreur de Supabase", () => {
    expect(authErrorMessage({ code: "invalid_credentials" }, t)).toBe(
      "auth.errors.invalidCredentials",
    );
    expect(authErrorMessage({ code: "email_exists" }, t)).toBe("auth.errors.userExists");
    expect(authErrorMessage({ code: "otp_expired" }, t)).toBe("auth.errors.badCode");
  });

  it("reconnaît une coupure réseau, et sinon donne un message général", () => {
    expect(authErrorMessage(new Error("Failed to fetch"), t)).toBe("auth.errors.network");
    expect(authErrorMessage("bizarre", t)).toBe("auth.errors.generic");
  });

  it("repère un compte pas encore confirmé", () => {
    expect(isEmailNotConfirmed({ code: "email_not_confirmed" })).toBe(true);
    expect(isEmailNotConfirmed(null)).toBe(false);
  });
});
