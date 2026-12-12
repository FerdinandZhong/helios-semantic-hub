"""Demo stand-in catalog plugin. [catalogs.default] catalog = "file", path = "glossary.json".

JSON: {"glossaries":[{"guid","name","terms":[{"guid","name","shortDescription",
"longDescription","abbreviation","assigned":["main.T.Col", ...]}]}]}
"""
import json
from pathlib import Path


class FileGlossary:
    def __init__(self, path):
        self._g = json.loads(Path(path).read_text())["glossaries"]

    @classmethod
    def from_catalog(cls, settings):
        return cls(settings.options["path"])

    def list_glossaries(self):
        return [{"guid": g["guid"], "name": g["name"]} for g in self._g]

    def list_terms(self, glossary_guid):
        g = next(g for g in self._g if g["guid"] == glossary_guid)
        return [{k: v for k, v in t.items() if k != "assigned"} for t in g["terms"]]

    def assigned_entities(self, term_guid):
        return [{"displayText": a} for g in self._g for t in g["terms"]
                if t["guid"] == term_guid for a in t["assigned"]]


if __name__ == "__main__":
    import tempfile, os
    f = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False)
    json.dump({"glossaries": [{"guid": "g", "name": "G", "terms": [
        {"guid": "t", "name": "T", "shortDescription": "d", "assigned": ["main.A.B"]}]}]}, f); f.close()
    c = FileGlossary(f.name); os.unlink(f.name)
    assert c.list_glossaries() == [{"guid": "g", "name": "G"}]
    assert c.list_terms("g") == [{"guid": "t", "name": "T", "shortDescription": "d"}]
    assert c.assigned_entities("t") == [{"displayText": "main.A.B"}]
    print("ok")
