import assert from "node:assert/strict";
import test from "node:test";
import { find } from "../../src/lib/catalog.ts";
import { documentModel, helpModel, welcomeModel } from "../../src/build/model.ts";
import type { PortfolioDocument } from "../../src/build/documents.ts";

test("server welcome models own independent navigation state", () => {
  const first = welcomeModel();
  const second = welcomeModel();

  first.state.navigateTo("chrono");
  first.state.showError("load failed");

  assert.equal(first.state.currentDocument?.repository, "chrono");
  assert.equal(first.state.message, "load failed");
  assert.equal(second.state.isWelcome, true);
  assert.equal(second.state.currentDocument, null);
  assert.equal(second.state.message, null);
  assert.equal(second.documentHtml, null);
  assert.equal(second.loading, false);
});

test("help models open the requested page without changing welcome presentation", () => {
  const model = helpModel("commands", "<p>help content</p>");

  assert.equal(model.state.isHelpOpen, true);
  assert.equal(model.state.helpPage, "commands");
  assert.equal(model.state.helpTag, null);
  assert.equal(model.state.isWelcome, true);
  assert.equal(model.state.currentDocument, null);
  assert.equal(model.helpHtml, "<p>help content</p>");
  assert.equal(model.documentHtml, null);
  assert.equal(model.documentBytes, 0);
  assert.equal(model.totalLines, 1);
});

test("document models preserve selection and metrics while flooring only the line count", () => {
  const entry = find("chrono");
  assert.ok(entry);
  const expectedLines = new Map([[-1, 1], [0, 1], [1, 1], [3, 3]]);

  for (const [lines, totalLines] of expectedLines) {
    const document: PortfolioDocument = {
      entry,
      key: "chrono",
      source: "\uFEFFé\r\n",
      html: "<article>rendered</article>",
      bytes: 7,
      lines,
    };
    const model = documentModel(document);

    assert.equal(model.state.currentFolder, entry);
    assert.equal(model.state.currentDocument, entry);
    assert.equal(model.state.isReading, true);
    assert.equal(model.state.isWelcome, false);
    assert.equal(model.documentHtml, "<article>rendered</article>");
    assert.equal(model.documentSource, null);
    assert.equal(model.documentBytes, 7);
    assert.equal(model.totalLines, totalLines);
    assert.equal(model.positionLine, 1);
  }
});
