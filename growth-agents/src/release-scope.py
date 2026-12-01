"""Check the public website paths eligible for a scheduled growth release."""

import re
import subprocess
import sys


RELEASE_PATHS = {
    "public/index.html",
    "public/sitemap.xml",
    "gold-membership/public/index.html",
    "gold-membership/public/pricing.html",
}
ARTICLE_PATH = re.compile(r"public/articles/[a-z0-9]+(?:-[a-z0-9]+)*\.html")


def git(*args):
    return subprocess.check_output(["git", *args], text=True)


def main(base, head):
    changes = git("diff", "--no-renames", "--name-status", "-z", f"{base}...{head}")
    fields = changes.rstrip("\0").split("\0") if changes else []
    if not 1 <= len(fields) // 2 <= 12:
        sys.exit("A growth release must change between 1 and 12 website files.")

    for status, path in zip(fields[::2], fields[1::2]):
        eligible_path = path in RELEASE_PATHS or ARTICLE_PATH.fullmatch(path)
        mode = git("ls-tree", head, "--", path).split(maxsplit=1)[0:1]
        if status not in {"A", "M"} or not eligible_path or mode != ["100644"]:
            sys.exit(f"Outside growth release scope: {status} {path!r}")

    git("diff", "--check", f"{base}...{head}")
    print(f"Growth release scope passed for {head}.")


if __name__ == "__main__":
    main(*sys.argv[1:])
