import os
from dataclasses import dataclass

import requests


OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models"


@dataclass
class UsageCostBreakdown:
    model_name: str
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    prompt_price_per_token: float | None
    completion_price_per_token: float | None
    prompt_cost_usd: float
    completion_cost_usd: float
    total_cost_usd: float
    has_complete_pricing: bool


class OpenRouterCostService:
    _pricing_cache = None

    @classmethod
    def _default_prices(cls):
        prompt_default = os.environ.get("OPENROUTER_DEFAULT_PROMPT_PRICE_PER_TOKEN")
        completion_default = os.environ.get("OPENROUTER_DEFAULT_COMPLETION_PRICE_PER_TOKEN")
        try:
            prompt = float(prompt_default) if prompt_default is not None else None
        except ValueError:
            prompt = None
        try:
            completion = float(completion_default) if completion_default is not None else None
        except ValueError:
            completion = None
        return prompt, completion

    @classmethod
    def _fetch_pricing_map(cls):
        headers = {}
        api_key = os.environ.get("OPENROUTER_API_KEY")
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"

        response = requests.get(OPENROUTER_MODELS_URL, headers=headers, timeout=10)
        response.raise_for_status()
        payload = response.json()
        models = payload.get("data", [])

        pricing_map = {}
        for item in models:
            model_id = item.get("id")
            pricing = item.get("pricing") or {}
            if not model_id:
                continue
            try:
                prompt = float(pricing.get("prompt")) if pricing.get("prompt") is not None else None
            except (TypeError, ValueError):
                prompt = None
            try:
                completion = float(pricing.get("completion")) if pricing.get("completion") is not None else None
            except (TypeError, ValueError):
                completion = None
            pricing_map[model_id] = {
                "prompt": prompt,
                "completion": completion,
            }
        return pricing_map

    @classmethod
    def get_prices_for_model(cls, model_name: str):
        if cls._pricing_cache is None:
            try:
                cls._pricing_cache = cls._fetch_pricing_map()
            except Exception:
                cls._pricing_cache = {}

        model_prices = cls._pricing_cache.get(model_name, {})
        prompt = model_prices.get("prompt")
        completion = model_prices.get("completion")

        default_prompt, default_completion = cls._default_prices()
        if prompt is None:
            prompt = default_prompt
        if completion is None:
            completion = default_completion
        return prompt, completion

    @classmethod
    def calculate_costs(cls, model_name: str, prompt_tokens: int, completion_tokens: int):
        prompt_price, completion_price = cls.get_prices_for_model(model_name or "")
        prompt_cost = (prompt_tokens or 0) * (prompt_price or 0.0)
        completion_cost = (completion_tokens or 0) * (completion_price or 0.0)
        total_tokens = (prompt_tokens or 0) + (completion_tokens or 0)
        has_complete = prompt_price is not None and completion_price is not None

        return UsageCostBreakdown(
            model_name=model_name or "",
            prompt_tokens=prompt_tokens or 0,
            completion_tokens=completion_tokens or 0,
            total_tokens=total_tokens,
            prompt_price_per_token=prompt_price,
            completion_price_per_token=completion_price,
            prompt_cost_usd=prompt_cost,
            completion_cost_usd=completion_cost,
            total_cost_usd=prompt_cost + completion_cost,
            has_complete_pricing=has_complete,
        )
