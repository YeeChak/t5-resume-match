"""Explicit connectivity probes, isolated from profile persistence."""

import json
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException


def test_connection(config):
    """An explicit user action only. Synthetic probe, no Resume/JD and no response echo."""
    suffix = "/responses" if config.api_style == "responses" else "/chat/completions"
    endpoint = config.base_url if config.base_url.endswith(suffix) else config.base_url + suffix
    if config.api_style == "responses":
        payload = {
            "model": config.model,
            "input": "Connection test. Reply with OK.",
            "max_output_tokens": 64,
        }
    else:
        payload = {
            "model": config.model,
            "messages": [{"role": "user", "content": "Connection test. Reply with OK."}],
            "max_tokens": 64,
        }
        if urlsplit(endpoint).hostname == "api.deepseek.com" and config.model in {
            "deepseek-flash",
            "deepseek-v4-flash",
            "deepseek-v4-pro",
        }:
            payload["thinking"] = {"type": "disabled"}
    try:
        with httpx.Client(timeout=15, follow_redirects=False) as client:
            with client.stream(
                "POST",
                endpoint,
                json=payload,
                headers={"Authorization": "Bearer " + config.api_key.get_secret_value()},
            ) as response:
                if response.status_code in (401, 403):
                    raise HTTPException(422, "鉴权失败，请检查 API Key 及模型访问权限。")
                if response.status_code == 429:
                    raise HTTPException(429, "模型服务限流或额度不足，请稍后检查。")
                response.raise_for_status()
                chunks, size = [], 0
                for chunk in response.iter_bytes():
                    size += len(chunk)
                    if size > 128 * 1024:
                        raise ValueError("probe too large")
                    chunks.append(chunk)
        result = json.loads(b"".join(chunks))
        if config.api_style == "responses":
            valid = result.get("status") == "completed" and any(
                part.get("type") == "output_text" and bool(part.get("text"))
                for item in result.get("output", [])
                if item.get("type") == "message"
                for part in item.get("content", [])
            )
        else:
            choice = result["choices"][0]
            message = choice["message"]
            valid = (
                choice.get("finish_reason") == "stop"
                and not message.get("refusal")
                and isinstance(message.get("content"), str)
                and bool(message["content"].strip())
            )
        if not valid:
            raise ValueError("incomplete response")
    except HTTPException:
        raise
    except httpx.TimeoutException:
        raise HTTPException(504, "连接测试超时，请检查地址或稍后重试。") from None
    except (httpx.HTTPError, ValueError, KeyError, TypeError, IndexError, AttributeError):
        raise HTTPException(
            502, "未收到完整有效的模型回复，请检查地址、模型名和接口协议。"
        ) from None
    return {
        "ok": True,
        "message": "连接成功，模型已回复。仅验证连接；尚未保存，也未验证业务输出质量。",
    }
