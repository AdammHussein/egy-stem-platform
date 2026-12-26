import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { confirmPasswordReset, sendPasswordResetEmail, verifyPasswordResetCode } from "firebase/auth";
import { I18nProvider } from "../i18n/I18nProvider";
import ResetPassword from "./ResetPassword";

vi.mock("firebase/auth", () => ({ confirmPasswordReset: vi.fn(), verifyPasswordResetCode: vi.fn(), sendPasswordResetEmail: vi.fn() }));
vi.mock("firebase/firestore", () => ({ doc: vi.fn(), getDoc: vi.fn(async () => ({ data: () => undefined })) }));
vi.mock("../firebase/config", () => ({ db: {}, auth: { app: { options: { authDomain: "x.test" } } } }));

const LoginStub = () => <p>login {useLocation().state?.email}</p>;
const open = (search) => render(
  <I18nProvider><MemoryRouter initialEntries={[`/reset-password${search}`]}><Routes><Route path="/reset-password" element={<ResetPassword />} /><Route path="/login" element={<LoginStub />} /></Routes></MemoryRouter></I18nProvider>,
);
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const err = (code) => Object.assign(new Error(code), { code });

beforeEach(() => { vi.resetAllMocks(); localStorage.clear(); });

describe("choosing a new password", () => {
  it("checks the link, refuses short or different passwords, then saves", async () => {
    verifyPasswordResetCode.mockResolvedValue("kid@example.com");
    confirmPasswordReset.mockResolvedValue();
    open("?mode=resetPassword&oobCode=abc&lang=en");
    expect(await screen.findByText("kid@example.com")).toBeTruthy();
    const save = screen.getByRole("button", { name: "Save the new password" });
    type(/^New password(?! again)/, "short");
    fireEvent.click(save);
    expect(screen.getByRole("alert").textContent).toMatch(/8 characters/);
    type(/^New password(?! again)/, "long-enough");
    type(/^New password again/, "long-enougH");
    fireEvent.click(save);
    expect(screen.getByRole("alert").textContent).toMatch(/different/);
    expect(confirmPasswordReset).not.toHaveBeenCalled();
    type(/^New password again/, "long-enough");
    fireEvent.click(save);
    fireEvent.click(await screen.findByRole("link", { name: "Log in" }));
    expect(confirmPasswordReset).toHaveBeenCalledWith(expect.anything(), "abc", "long-enough");
    expect(screen.getByText("login kid@example.com")).toBeTruthy();
  });

  it("offers a new link when this one is used or missing, without saying whether the account exists", async () => {
    verifyPasswordResetCode.mockRejectedValue(err("auth/expired-action-code"));
    sendPasswordResetEmail.mockRejectedValue(err("auth/user-not-found"));
    open("?oobCode=old");
    await screen.findByText("This link no longer works");
    type("Email", "who@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Send a new link" }));
    await waitFor(() => expect(screen.getByText(/If this email has an account/)).toBeTruthy());
  });
});
