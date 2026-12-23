import { useState } from "react";
import Zaki from "./Zaki";

/** Sign-in and sign-up form. The robot looks over the top edge, and shuts its eyes while a password is typed. */
export default function AuthCard({ children, onSubmit }) {
  const [mood, setMood] = useState("idle");
  return (
    <form
      className="auth-card"
      noValidate
      onSubmit={onSubmit}
      onFocus={(e) => setMood(e.target.type === "password" ? "sleeping" : e.target.matches("input, select") ? "hello" : "idle")}
      onBlur={() => setMood("idle")}
    >
      <Zaki head mood={mood} className="auth-bot" />
      {children}
    </form>
  );
}
