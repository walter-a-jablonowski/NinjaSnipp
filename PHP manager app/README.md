# NinjaSnipp Manager

A snippet manager app that has some special features

- File system based, multiple source folders
- Nested includes
- "Soft links": Files and folders can be used multiple times

See snippet_template.yml

### URL args

- initially load data folder `index.php?data=Demo%202` (key from config)

### File viewer

The sidebar file tree shows snippets and folders from all source folders of the current data set.

- **Files / Recent tabs** plus search
- **Ordinal prefixes**: a leading two-digit prefix on a name (e.g. `11 Common`, `20 router.yml`) is hidden in the UI but kept on disk. Sorting is by the real (prefixed) name, so the prefixes define the order.
- **Drag & drop reorder**: drag an item above/below a sibling to reorder it *within the same level*. The ordinal prefixes are rewritten on disk to match (across all merged source folders at once); file colors are preserved. Reordering only — items can't be dragged into another folder. Included items (links) can't be dragged.
- **Item menu** (⋮ right of each name):
  - Folder: New Snippet, New Folder, New Link, color swatches, Rename, Open in Explorer, Delete
  - File: color swatches, Rename, Open in Explorer, Delete
  - Link (included item): New Snippet/Folder/Link (for included folders) and **Remove link** (deletes only the empty `INCLUDE` marker, never the target)
- **Top "New…" dropdown** (right of the Files/Recent tabs): New Snippet, New Folder, New Link at the root level
- **Color tagging**: pick a swatch in the menu to tag a file/folder; stored in `.sys/ninja.json` (palette per theme in settings)
- When a name exists in several merged sources, create/color/rename actions ask for / apply to the relevant source(s) — see `foldersMerged` below

### `foldersMerged` modes (`nav.foldersMerged` in settings)

| Aspect | `false` (default) | `true` |
|---|---|---|
| **Same-name folders** | Last source wins, one entry shown | Merged into one tree entry |
| **Same-name files** | Last source wins, one entry shown | All shown as separate entries |
| **Folder icon** | Normal folder icon | `bi-folder-symlink` icon |
| **Source label in menu** | Shows one source label | Shows all source labels joined with `&` |
| **Create file/folder** | In current base or root select | Same; select shows all bases at root |
| **Rename folder** | Renames in one base | Renames in all bases in parallel |
| **Delete folder** | Deletes in one base | Deletes in all bases in parallel |
| **Set color** | Written to one base `.sys/ninja.json` | Written to all bases `.sys/ninja.json` |
| **Open in Explorer** | Single menu item | Sub-menu entry per base |

### File system include feature

Combined base folders: cmn plus detail (see settings)

- File: `11 INCLUDE error-handling`
- Folder: `11 INCLUDE common`
- current data folder only
- the target is resolved by name at a source root (any ordinal prefix on the marker is ignored)
- create/remove via the file viewer menus (**New Link** / **Remove link**), or by adding/deleting the marker file directly

### File format

version 3

A new snippet starts from [snippet_template.yml](snippet_template.yml), the current format (New Snippet, and the AI's snippet_create). The fields:

```yml
id:                     # Names the prompt: YYYY-MM-DD.NN-V1 (created, number of the day); never changes,
                        # a new snippet or a duplicate gets a new one
version: 3              # Snipp file format version, changes only on a format migration
sc:                     # Shortcut for use in a Win app
short:                  # Short desc
usage:                  # Full text or yml keys
  head: |               # Common information to show above the vars
    Why/when use this prompt? (Token usage: ?)

    - Main Feature
  maybe:                # Optional include prompt portions (MAYBE-syntax)
    myVar: explanation
  vars:                 # Placeholders use in snippet
    myVar: explanation
  text: |               # Explaination with default headlines


                        # v prompt usage information
    ### Usage           # How to use the prompt

    -

    ### Limitations

    - Known issues

    <secondary>         # Text below this rendered grey ("promot deveopment information")

    ### Features details

    - Features details

    ### Prompt output handling

    - Example output
    - How to use...

    -- Tasks (color: red) --------   # Things that need to be worked on in this prompt

    -- Dev --------

    ### How it works

    - How it works and why the prompt was made this way
    - Misc detail explaination

    ### Made with       # How the prompt was made

    LLM:

    > You are a highly skilled developer and prompt engineer...

    ### Changelog

    - 1.0:

content: |    # Snippet
```

#### Required vs. optional fields

Only `content` is enforced. The editor blocks saving when `content` is empty (`Content is required`). All other fields are optional: the loader and saver (`SnippetStore::load` / `SnippetStore::save`) do no field validation, and the preview renders every field conditionally (missing fields are simply skipped or default to empty).

| Field | Required | Coemmnts |
|---|---|---|
| `content` | **Yes** | Save is rejected if empty (`md` and `yml`) |
| `id` | No | Rendered only if present |
| `version` | No | Not validated or enforced |
| `sc` | No | Saved as empty string when blank |
| `short` | No | Rendered only if present |
| `usage` | No | Whole block optional; saved as empty string when blank |
| `usage.head` | No | Rendered only if present |
| `usage.maybe` | No | Rendered only if present |
| `usage.vars` | No | Rendered only if present |
| `usage.text` | No | Rendered only if present |

### Placeholders

- `{{placholder}}`
- `{{placholder=default}}`
- `{{placholder=one|two|three}}`
  - first currently is default
- `{{include: "Snippet name"}}`
- Optional text:
  ```
  {{ MAYBE: SomeName }}
  Some optional text
  {{ END-MAYBE }}
  ```
- Optional text (inline): is merged in one line
  ```
  Before
  {{ MAYBE: SomeName }}
    Some optional text
  {{ END-MAYBE }}
  behind
  ```
- Optional text blocks can be nested, an inner block goes with its outer one
- Trick for optional text: `{{optional=My optional text}}`

### Sample

![alt text](misc/img.png)


LICENSE
----------------------------------------------------------

Copyright (C) Walter A. Jablonowski 2025, free under the [MIT license](LICENSE)

This app is build upon PHP and free software (see [credits](credits.md)).

[Privacy](https://walter-a-jablonowski.github.io/privacy.html) | [Legal](https://walter-a-jablonowski.github.io/imprint.html)

### Code structure

```
ajax.php                 routes ajax calls to the handlers in /ajax
ajax/files.php           tree listing, folders, links, renames, colors
ajax/snippets.php        snippet files, search, rendering
ajax/user.php            data set selection, settings, search history, recent snippets
ajax/ai.php              AI sidebar: chat turn, apply an accepted proposal, chat sessions
ajax/win.php             the Win app: all snippets of all data sets
lib/SnippetManager.php   builds the services below from the user settings
lib/Sources.php          data sets, source folders, path rules (which source a path lives in / is written to)
lib/FileTree.php         merged tree listing, INCLUDE links
lib/FileOperations.php   create folder / link, rename, reorder, delete folder
lib/SnippetStore.php     read / write / delete / duplicate snippet files
lib/ColorStore.php       folder and file colors (.sys/ninja.json)
lib/Search.php           full-text search
lib/Renderer.php         includes, MAYBE blocks, placeholders, copy output
lib/SnippetIndex.php     all snippets of all data sets for the Win app (sc, form or final text)
lib/UserStore.php        per-user settings and lists
lib/Ai/                  AI sidebar (plan and design: dev/ai_sidebar_plan.md)
  AiTools.php            tool registry: read tools, client tools, call() for every provider
  AiChanges.php          write tools: proposal (check, preview, warnings) and apply
  AiLibrary.php          how the tools address items (relative path + source label)
  AiCheck.php            the rules of snippet_check
  AiChat.php             tool loop of one turn (API providers)
  AiClient.php           OpenRouter / Gemini / Ollama in the OpenAI message shape
  AiClaude.php           Claude Code CLI as provider (runs the tool loop itself)
  AiMcpServer.php        the tools as stdio MCP server for Claude Code (entry: mcp/ai_tools.php)
  AiPrompt.php           system prompt (+ system_prompt.md)
  AiSessions.php         chat sessions, users/<user>/ai_sessions/
  AiArgs.php             typed reads of tool arguments
lib/snippet-form.js      the fill-in form of a snippet (preview, Win app): placeholders, MAYBE blocks, text
snippet_template.yml     a new snippet starts from it
tests/                   PHPUnit tests
tests/js/                JS tests (Node test runner)
tests/fixtures/          test cases shared by both
```

A handler returns the response array and reports a failure by throwing `RuntimeException` with a user-facing message; `ajax.php` turns it into `{success: false, message}`.

### Tests

```
composer install
composer test        # PHP
composer test:js     # JS, needs Node 22+ (no npm packages)
```

Every PHP test runs on a fresh temporary data set with two sources, so no real data is touched.

The JS tests cover the front-end logic that has no DOM dependency: placeholder parsing, the inline snippet view, copy output, tree state, drag & drop renumbering, and that the open and recent snippets follow renames. Var row visibility and repeated placeholders use small stand-ins for the few DOM elements they touch. `tests/js/load.js` runs the browser scripts unchanged. The placeholder cases in `tests/fixtures/placeholders.json` run against both the PHP and the JS parser, and the copy output cases in `tests/fixtures/unwrap.json` against both unwrap functions, so the two stay in sync.
