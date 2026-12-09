import { describe, expect, it } from "vitest";
import { emailHtml } from "@/lib/email";

describe("emailHtml", () => {
  const html = emailHtml("Click to sign in:\n\nhttp://localhost:3000/auth/verify?token=abc&x=1\n\nLine one\nLine two <b>");

  it("shows the app icon and name", () => {
    expect(html).toContain('src="http://localhost:3000/email-icon.png"');
    expect(html).toContain("Meeting Database");
  });

  it("keeps paragraphs, line breaks and links", () => {
    expect(html).toContain('<p style="margin:0 0 16px">Click to sign in:</p>');
    expect(html).toContain('<a href="http://localhost:3000/auth/verify?token=abc&amp;x=1"');
    expect(html).toContain("Line one<br>Line two");
  });

  it("escapes HTML in the message", () => {
    expect(html).toContain("&lt;b&gt;");
    expect(html).not.toContain("<b>");
  });
});
