#!/bin/sh
# ---------------------------------------------------------------------------
# Double-click me to rebuild the game.
#
# The whole game lives in dist/Super Mario Bros.html, and that file is only a
# compiled copy of the source code in js/ and index.html.  If the game file
# ever gets mangled again (for example by opening it in TextEdit and saving),
# double-click this file and the game comes back in one second.
# ---------------------------------------------------------------------------
cd "$(dirname "$0")" || exit 1
python3 tools/build_single.py
status=$?
echo
if [ $status -eq 0 ]; then
  echo "SUCCESS: dist/Super Mario Bros.html has been rebuilt."
  echo "Copy that file to your USB stick - it is the whole game."
else
  echo "The build failed. Ask the Bionic agent for help."
fi
echo
read -r -p "Press Enter to close this window..." _
exit $status
