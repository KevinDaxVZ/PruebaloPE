from pydantic import BaseModel, EmailStr, Field, field_validator


def _check_password(v: str) -> str:
    if not any(c.isdigit() for c in v) or not any(c.isalpha() for c in v):
        raise ValueError("La contraseña debe tener letras y números")
    return v


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=150)
    marketing_opt_in: bool = False
    accept_terms: bool

    _pw = field_validator("password")(_check_password)

    @field_validator("accept_terms")
    @classmethod
    def must_accept(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Debes aceptar los términos y la política de privacidad")
        return v


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class EmailIn(BaseModel):
    email: EmailStr


class TokenIn(BaseModel):
    token: str


class ResetPasswordIn(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=128)

    _pw = field_validator("password")(_check_password)


class MessageOut(BaseModel):
    detail: str
