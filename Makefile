PORT ?= 8767
.PHONY: setup run smoke selfcheck rebuild-ui
setup:
	./setup.sh
run:
	./run.sh --port $(PORT)
smoke:
	.venv/bin/python amp/smoke_test.py
selfcheck:
	scripts/selfcheck.sh $(or $(SELFCHECK_PORT),8799)
# Needs Node 18+ and network (npm ci). Builds ui/semantic-ask/canvas.js in a scratch dir.
rebuild-ui:
	rm -rf .ui-build && mkdir .ui-build && cp ui/semantic-ask/src/package.json .ui-build/package.json
	cd .ui-build && npm install --no-audit --no-fund
	sh ui/semantic-ask/build.sh $(CURDIR)/.ui-build
	rm -rf .ui-build
