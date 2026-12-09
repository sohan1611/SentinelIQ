import { describe, expect, it } from "vitest";
import { normalizeLegacyBullets } from "./ReportSection";

describe("normalizeLegacyBullets", () => {
  it("converts a legacy paragraph into one Markdown list item per concern", () => {
    const heading = "## Key Concerns\n\n";
    const concerns = "– Historical restatement — including revenue. — Material revision? – Further review warranted.";
    const following = "\n\n## Conclusion\n\nReview the amended filings.";

    expect(normalizeLegacyBullets(heading + concerns + following)).toBe(
      heading + "- Historical restatement — including revenue.\n- Material revision?\n- Further review warranted." + following,
    );
  });

  it("preserves em dashes in ordinary paragraphs", () => {
    const paragraph = "Revenue increased — margins fell. — The underlying figures require review.";
    expect(normalizeLegacyBullets(paragraph)).toBe(paragraph);
  });

  it("preserves existing Markdown lists", () => {
    const list = "- Revenue was restated.\n- Review the next filing.";
    expect(normalizeLegacyBullets(list)).toBe(list);
  });
});
