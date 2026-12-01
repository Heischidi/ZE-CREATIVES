from pydantic import BaseModel, EmailStr, Field
from typing import Optional


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)


class RefreshRequest(BaseModel):
    refresh_token: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user_id: str
    role: str
    status: str
    first_name: str
    last_name: str
    email: str
    username: Optional[str] = None
    member_id: Optional[str] = None
    avatar_url: Optional[str] = None


class GoogleAuthRequest(BaseModel):
    credential: Optional[str] = None
    access_token: Optional[str] = None
    role: Optional[str] = None
    organisation_name: Optional[str] = None
    professional_headline: Optional[str] = None


class GoogleAuthResponse(BaseModel):
    needs_onboarding: bool = False
    pending_vetting: bool = False
    application_status: Optional[str] = None
    message: Optional[str] = None
    access_token: Optional[str] = None
    refresh_token: Optional[str] = None
    token_type: str = "bearer"
    user_id: Optional[str] = None
    role: Optional[str] = None
    status: Optional[str] = None
    first_name: str = ""
    last_name: str = ""
    email: str = ""
    username: Optional[str] = None
    member_id: Optional[str] = None
    avatar_url: Optional[str] = None


class ActivateAccountRequest(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str

    def model_post_init(self, __context) -> None:
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirmRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str

    def model_post_init(self, __context) -> None:
        if self.new_password != self.confirm_password:
            raise ValueError("Passwords do not match.")


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str

    def model_post_init(self, __context) -> None:
        if self.new_password != self.confirm_password:
            raise ValueError("Passwords do not match.")
