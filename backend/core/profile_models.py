"""Validated AI profile settings and administration requests."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator

from backend.modules.diagnosis.config import secure_url

Module = Literal["resume", "matching", "diagnosis", "vision"]
MODULES = ("resume", "matching", "diagnosis", "vision")
PROVIDER_KEYS = {
    "resume": "resume",
    "matching": "jobs",
    "diagnosis": "diagnosis",
    "vision": "resume",
}


class ModelConfig(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    base_url: str = Field(min_length=1, max_length=2048)
    model: str = Field(min_length=1, max_length=200)
    api_style: Literal["chat_completions", "responses"] = "chat_completions"
    api_key: SecretStr | None = Field(default=None, max_length=4096, repr=False)

    @field_validator("base_url")
    @classmethod
    def address(cls, value):
        try:
            return secure_url(value.strip())
        except Exception:
            raise ValueError("需要合法 HTTPS 服务地址") from None

    @field_validator("model")
    @classmethod
    def model_name(cls, value):
        value = value.strip()
        if not value or any(ord(c) < 32 for c in value):
            raise ValueError("需要有效模型名")
        return value

    @field_validator("api_key")
    @classmethod
    def key(cls, value):
        if value is None:
            return None
        secret = value.get_secret_value().strip()
        if any(ord(c) < 32 for c in secret):
            raise ValueError("密钥格式无效")
        return SecretStr(secret) if secret else None


class UpdateConfig(ModelConfig):
    modules: list[Module] = Field(default_factory=list, max_length=4)
    revision: str = Field(min_length=1, max_length=64)
    profile_id: str | None = Field(default=None, max_length=64)
    profile_name: str = Field(default="我的供应商", min_length=1, max_length=80)
    source_module: Module | None = None

    @field_validator("profile_name")
    @classmethod
    def name(cls, value):
        if not value.strip():
            raise ValueError("供应商名称不能为空")
        return value.strip()


class SavedProfile(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    name: str = Field(min_length=1, max_length=80)
    config: ModelConfig


class ResetConfig(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    modules: list[Module] = Field(min_length=1, max_length=4)
    revision: str = Field(min_length=1, max_length=64)


class ProfileAction(ResetConfig):
    profile_id: str = Field(min_length=1, max_length=64)
    modules: list[Module] = Field(default_factory=list, max_length=4)


class RevealKey(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    revision: str = Field(min_length=1, max_length=64)
    module: Module
    profile_id: str | None = Field(default=None, max_length=64)


class SaveExit(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    revision: str = Field(min_length=1, max_length=64)
    update: UpdateConfig | None = None
