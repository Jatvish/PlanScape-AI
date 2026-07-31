from enum import StrEnum


class PlanScapeError(Exception):
    """Base class for expected application errors."""


class UploadValidationError(PlanScapeError):
    pass


class PreprocessingError(PlanScapeError):
    pass


class ProviderErrorCode(StrEnum):
    NOT_CONFIGURED = "PROVIDER_NOT_CONFIGURED"
    AUTHENTICATION_FAILED = "PROVIDER_AUTHENTICATION_FAILED"
    BILLING_OR_QUOTA = "PROVIDER_BILLING_OR_QUOTA"
    MODEL_UNAVAILABLE = "PROVIDER_MODEL_UNAVAILABLE"
    RATE_LIMITED = "PROVIDER_RATE_LIMITED"
    TIMEOUT = "PROVIDER_TIMEOUT"
    STRUCTURED_OUTPUT_INVALID = "STRUCTURED_OUTPUT_INVALID"
    UPSTREAM_ERROR = "PROVIDER_UPSTREAM_ERROR"
    LOCAL_PROVIDER_UNREACHABLE = "LOCAL_PROVIDER_UNREACHABLE"


class ProviderError(PlanScapeError):
    """Safe provider failure suitable for an API response.

    Messages are application-authored and must never contain credentials,
    upstream request bodies, or raw provider responses.
    """

    def __init__(
        self,
        message: str,
        *,
        code: ProviderErrorCode = ProviderErrorCode.UPSTREAM_ERROR,
        provider: str = "openai",
        retryable: bool = False,
        request_id: str | None = None,
        http_status: int = 502,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.provider = provider
        self.retryable = retryable
        self.request_id = request_id
        self.http_status = http_status


class ProviderTimeoutError(ProviderError):
    def __init__(
        self,
        message: str = "The provider request timed out. Retry the extraction.",
        *,
        provider: str = "openai",
        request_id: str | None = None,
    ) -> None:
        super().__init__(
            message,
            code=ProviderErrorCode.TIMEOUT,
            provider=provider,
            retryable=True,
            request_id=request_id,
            http_status=504,
        )


class ProviderMalformedOutputError(ProviderError):
    def __init__(
        self,
        message: str = (
            "The provider returned output that did not match ArchitecturalEvidence 1.0."
        ),
        *,
        provider: str = "openai",
        request_id: str | None = None,
    ) -> None:
        super().__init__(
            message,
            code=ProviderErrorCode.STRUCTURED_OUTPUT_INVALID,
            provider=provider,
            retryable=True,
            request_id=request_id,
            http_status=502,
        )
