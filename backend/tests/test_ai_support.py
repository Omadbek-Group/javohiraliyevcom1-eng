"""Shared fixtures for AI tests: a valid concept and a fake Anthropic client."""

import copy
from types import SimpleNamespace
from typing import Any


def concept_dict(title: str = "A") -> dict[str, Any]:
    """10 x 8 m single-floor house, 80 m² indoor, rooms tile the footprint exactly."""
    return {
        "title": title,
        "summary": "s",
        "exterior_style": "modern",
        "exterior_description": "d",
        "roof_type": "gable",
        "roof_pitch_deg": 30,
        "palette": [{"name": "white", "hex": "#FFFFFF", "usage": "walls"}],
        "interior_notes": ["n"],
        "materials": [{"name": "brick", "category": "walls", "note": "load-bearing walls"}],
        "has_garage": False,
        "has_balcony": False,
        "floors": [
            {
                "level": 0,
                "height": 2.8,
                "footprint_width": 10,
                "footprint_depth": 8,
                "rooms": [
                    {"name": "Living", "kind": "living", "x": 0, "y": 0, "width": 6, "depth": 5},
                    {"name": "Kitchen", "kind": "kitchen", "x": 6, "y": 0, "width": 4, "depth": 5},
                    {"name": "Bedroom", "kind": "bedroom", "x": 0, "y": 5, "width": 6, "depth": 3},
                    {"name": "Bath", "kind": "bathroom", "x": 6, "y": 5, "width": 4, "depth": 3},
                ],
                "doors": [
                    {"from_room": "Living", "to_room": "outside", "width": 1.0},
                    {"from_room": "Living", "to_room": "Kitchen", "width": 0.9},
                ],
                "windows": [{"room": "Living", "wall_side": "north", "width": 1.5, "height": 1.4}],
            }
        ],
    }


def concept_set(*concepts: dict[str, Any]) -> dict[str, Any]:
    return {"concepts": [copy.deepcopy(c) for c in concepts]}


class FakeStream:
    def __init__(self, text: str, stop_reason: str = "end_turn", error: Exception | None = None) -> None:
        self._final = SimpleNamespace(stop_reason=stop_reason, content=[SimpleNamespace(type="text", text=text)])
        self._error = error

    async def __aenter__(self) -> "FakeStream":
        if self._error:
            raise self._error
        return self

    async def __aexit__(self, *_: object) -> None:
        return None

    async def get_final_message(self) -> SimpleNamespace:
        return self._final


class FakeAnthropic:
    """Mimics client.beta.messages.stream(...); returns queued FakeStreams in order and records calls."""

    def __init__(self, *streams: FakeStream) -> None:
        self._streams = list(streams)
        self.calls: list[dict[str, Any]] = []
        self.beta = SimpleNamespace(messages=SimpleNamespace(stream=self._stream))

    def _stream(self, **kwargs: Any) -> FakeStream:
        self.calls.append(kwargs)
        return self._streams.pop(0)
