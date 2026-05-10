"""Pydantic Settings — all configuration loaded from environment variables."""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── Application ──────────────────────────────────────────────────────────
    app_name: str = "ALDLC Agent"
    environment: Literal["development", "staging", "production"] = "development"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    api_host: str = "0.0.0.0"
    api_port: int = 8080
    worker_concurrency: int = 8

    # ── Auth ─────────────────────────────────────────────────────────────────
    api_secret_key: SecretStr = Field(..., alias="API_SECRET_KEY")
    internal_api_base_url: str = Field(..., alias="INTERNAL_API_BASE_URL")

    # ── Model Provider API Keys ───────────────────────────────────────────────
    anthropic_api_key: SecretStr = Field(..., alias="ANTHROPIC_API_KEY")
    openai_api_key: SecretStr = Field(..., alias="OPENAI_API_KEY")
    google_api_key: SecretStr = Field(..., alias="GOOGLE_API_KEY")
    # Qwen via Alibaba Cloud DashScope
    dashscope_api_key: SecretStr = Field(..., alias="DASHSCOPE_API_KEY")
    # DeepSeek
    deepseek_api_key: SecretStr = Field(..., alias="DEEPSEEK_API_KEY")

    # ── Model endpoints (optional overrides for self-hosted) ──────────────────
    anthropic_base_url: str | None = None
    openai_base_url: str | None = None

    # ── Memory — Mem0 ─────────────────────────────────────────────────────────
    mem0_api_key: SecretStr = Field(..., alias="MEM0_API_KEY")
    mem0_org_id: str = Field(..., alias="MEM0_ORG_ID")
    mem0_project_id: str = Field(..., alias="MEM0_PROJECT_ID")

    # ── Sandbox — E2B ────────────────────────────────────────────────────────
    e2b_api_key: SecretStr = Field(..., alias="E2B_API_KEY")
    e2b_sandbox_template: str = "python-3-12"
    e2b_sandbox_timeout_seconds: int = 300

    # ── Observability — LangSmith ────────────────────────────────────────────
    langsmith_api_key: SecretStr | None = Field(None, alias="LANGSMITH_API_KEY")
    langsmith_project: str = "aldlc-agent"
    langsmith_endpoint: str = "https://api.smith.langchain.com"
    langchain_tracing_v2: bool = True

    # ── Security Gates ───────────────────────────────────────────────────────
    snyk_token: SecretStr = Field(..., alias="SNYK_TOKEN")
    sonarqube_url: str = Field(..., alias="SONARQUBE_URL")
    sonarqube_token: SecretStr = Field(..., alias="SONARQUBE_TOKEN")
    sonarqube_project_key: str = Field(..., alias="SONARQUBE_PROJECT_KEY")
    security_max_retries: int = 3

    # ── MCP Server URLs ──────────────────────────────────────────────────────
    mcp_github_url: str = Field(..., alias="MCP_GITHUB_URL")
    mcp_jira_url: str = Field(..., alias="MCP_JIRA_URL")
    mcp_slack_url: str = Field(..., alias="MCP_SLACK_URL")
    mcp_notion_url: str = Field(..., alias="MCP_NOTION_URL")
    mcp_gmail_url: str = Field(..., alias="MCP_GMAIL_URL")
    mcp_linear_url: str | None = Field(None, alias="MCP_LINEAR_URL")
    mcp_cloudwatch_url: str | None = Field(None, alias="MCP_CLOUDWATCH_URL")
    mcp_datadog_url: str | None = Field(None, alias="MCP_DATADOG_URL")
    mcp_sentry_url: str | None = Field(None, alias="MCP_SENTRY_URL")
    mcp_pagerduty_url: str | None = Field(None, alias="MCP_PAGERDUTY_URL")

    # ── A2A ──────────────────────────────────────────────────────────────────
    a2a_base_url: str = Field(..., alias="A2A_BASE_URL")
    a2a_auth_token: SecretStr = Field(..., alias="A2A_AUTH_TOKEN")

    # ── Slack (for human notifications) ──────────────────────────────────────
    slack_bot_token: SecretStr = Field(..., alias="SLACK_BOT_TOKEN")
    slack_approval_channel: str = "#ai-agent-approvals"

    # ── GitHub ───────────────────────────────────────────────────────────────
    github_token: SecretStr = Field(..., alias="GITHUB_TOKEN")
    github_default_org: str = Field(..., alias="GITHUB_DEFAULT_ORG")

    # ── Model Cost Table (USD per 1M tokens) ─────────────────────────────────
    model_cost_input_per_m: dict[str, float] = {
        "claude-opus-4-7": 15.00,
        "gpt-5.5": 10.00,
        "gemini-3.1-pro": 3.50,
        "qwen-3.5": 0.60,
        "deepseek-v4": 0.27,
    }
    model_cost_output_per_m: dict[str, float] = {
        "claude-opus-4-7": 75.00,
        "gpt-5.5": 30.00,
        "gemini-3.1-pro": 10.50,
        "qwen-3.5": 2.40,
        "deepseek-v4": 1.10,
    }

    @field_validator("environment", mode="before")
    @classmethod
    def lower_env(cls, v: str) -> str:
        return v.lower()


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached singleton Settings instance."""
    return Settings()  # type: ignore[call-arg]
