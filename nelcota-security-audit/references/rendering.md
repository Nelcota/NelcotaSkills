# Cross-site scripting prevention

Start with what the user should see. A note title is usually plain text. A formatted article may need a limited HTML vocabulary. Preserve that distinction in the fix and its tests.

## Identify the rendering context

For stored content, include later viewers and other surfaces such as moderation views. For reflected content, include the response template. For client-side DOM updates, include the final browser operation after hydration or rerendering. These categories can overlap. Record where the value came from, the transformations, the final context, and the protection that applies there.

| Intended output | Defensive implementation | Evidence in a local fixture |
| --- | --- | --- |
| Plain text in an ordinary element | Use framework text interpolation or assign the original string to `textContent` on a text container. Let the template engine escape server-rendered text once. | The visible text matches the original string exactly and the value creates no child elements. |
| Link label and destination | Render the label as text. Parse the destination with the application's trusted base URL, check the resulting protocol and origin against the product policy, and assign the validated URL. | Verify an approved link still works and a disallowed destination produces the expected fallback. |
| Deliberately formatted HTML | Apply a maintained HTML sanitizer configured for the allowed elements, attributes, and URL policy after markup conversion. Keep the sanitized output intact through rendering. | An allowed emphasis element survives. A benign element outside the product vocabulary is removed as specified. |
| Script, style, or inline event code | Keep dynamic data separate from executable source. Use event listeners and predefined style choices. | A change to the data affects only the intended text or approved presentation choice. |

An escaped text node does not validate a URL. A raw HTML API such as React's `dangerouslySetInnerHTML` requires evidence about the value and its sanitization. Its presence alone does not establish XSS. Content Security Policy can add protection while the rendering boundary still needs review.

## Verify without executing untrusted code

Open the self-contained [note preview](../examples/note-preview.html) locally. The initial sample uses harmless formatting characters. Confirm that the angle brackets, quotes, and ampersand appear literally. Change the title, then clear it. The preview should update without retaining old content.

For automated checks, compare the text node with the fixture and assert that the preview creates no elements from it. A formatting tag becoming an element confirms unexpected HTML interpretation for a plain-text field. That observation alone does not demonstrate script execution. Report the exact behavior and limit the conclusion to the tested context.

See the [OWASP XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html) for context-specific encoding, sanitization, and browser APIs.
