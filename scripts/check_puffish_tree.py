#!/usr/bin/env python3
"""Lint a Puffish Skills category's definitions.json for silent stub nodes.

Closes a blind spot the mc5e:test/run_all marker-entity harness structurally
cannot reach: those tests call the *.mcfunction files a tree node's reward
points at, directly. They never touch the tree's own JSON, so a definition
with an empty (or missing) `rewards` array would still pass all assertions —
a node that "reads as working" (a title, an icon, a place in the tree) but
does nothing when a player actually clicks it. That is exactly the bug this
found live: a stub node with no rewards at all is indistinguishable, from
the test suite's point of view, from a real one.

Policy: every definition must either
  - have a non-empty `rewards` array, or
  - say so — its `description` must contain "not yet implemented".
No vanilla command reads a datapack's own JSON files as data (`/data get`
only targets entities/blocks/storage), so this cannot be expressed as an
in-game assertion; it runs as a plain repo-local check instead.

Usage:
    python3 scripts/check_puffish_tree.py [category_dir ...]
Defaults to every category listed in config/puffish_skills/config.json's
"categories" array if none given (that is the same list Puffish itself
loads — see config.json's own `categories` field), so adding class #2
without also registering it there gets skipped, not caught — an unregistered category directory is invisible to both this check and Puffish, not just at
runtime. Previously hardcoded to fighter alone, which meant this check
would have silently stopped covering classes 2-12 (final review, Harness
finding).
"""
import json
import sys
from pathlib import Path

STUB_MARKER = "not yet implemented"


def check_category(category_dir: Path) -> list[str]:
    definitions_path = category_dir / "definitions.json"
    definitions = json.loads(definitions_path.read_text())

    failures = []
    for skill_id, definition in definitions.items():
        rewards = definition.get("rewards", [])
        description = definition.get("description", "")
        if isinstance(description, dict):
            description = description.get("text", "")
        stub_marked = STUB_MARKER in description.lower()
        if not rewards and not stub_marked:
            failures.append(
                f"{category_dir.name}/{skill_id}: no rewards and description "
                f"doesn't say '{STUB_MARKER}' — this node does nothing when "
                f"unlocked, silently"
            )
    return failures


def discover_category_dirs(repo_root: Path) -> list[Path]:
    """Every category Puffish itself loads, per config/puffish_skills/config.json."""
    categories_root = repo_root / "config" / "puffish_skills" / "categories"
    config_path = repo_root / "config" / "puffish_skills" / "config.json"
    config = json.loads(config_path.read_text())
    return [categories_root / name for name in config.get("categories", [])]


def main(argv: list[str]) -> int:
    repo_root = Path(__file__).resolve().parent.parent
    category_dirs = (
        [Path(p) for p in argv] if argv else discover_category_dirs(repo_root)
    )

    all_failures = []
    total_checked = 0
    for category_dir in category_dirs:
        definitions = json.loads((category_dir / "definitions.json").read_text())
        total_checked += len(definitions)
        all_failures += check_category(category_dir)

    if all_failures:
        print("FAIL:")
        for failure in all_failures:
            print(f"  {failure}")
        return 1

    print(f"OK: {total_checked} definition(s) checked, all have rewards or are marked stubs")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
