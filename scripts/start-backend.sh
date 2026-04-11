#!/bin/sh

set -eu

find_python_with_uvicorn() {
  for candidate in \
    python \
    python3 \
    /opt/anaconda3/bin/python \
    /usr/local/anaconda3/bin/python \
    /Users/gabrielcruz/anaconda3/bin/python \
    /Users/gabrielcruz/miniconda3/bin/python
  do
    if [ -x "$candidate" ]; then
      if "$candidate" -c "import uvicorn" >/dev/null 2>&1; then
        printf '%s\n' "$candidate"
        return 0
      fi
      continue
    fi

    if command -v "$candidate" >/dev/null 2>&1; then
      resolved="$(command -v "$candidate")"
      if "$resolved" -c "import uvicorn" >/dev/null 2>&1; then
        printf '%s\n' "$resolved"
        return 0
      fi
    fi
  done

  return 1
}

PYTHON_BIN="$(find_python_with_uvicorn || true)"

if [ -z "$PYTHON_BIN" ]; then
  echo "Could not find a Python interpreter with uvicorn installed." >&2
  echo "Activate the environment that has your backend dependencies, then run npm start again." >&2
  exit 1
fi

echo "Starting backend with $PYTHON_BIN"
exec "$PYTHON_BIN" -m uvicorn main:app --reload --host 127.0.0.1 --app-dir backend
