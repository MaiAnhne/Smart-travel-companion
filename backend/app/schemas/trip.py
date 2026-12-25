from datetime import date

from pydantic import BaseModel, Field, field_validator, model_validator


def _strip_text(value: object) -> object:
    """Strip surrounding whitespace from string inputs before field constraints run."""
    if isinstance(value, str):
        return value.strip()
    return value


class TripBase(BaseModel):
    """Shared validation helpers for trip input schemas."""

    origin: str | None = Field(default=None, max_length=120)
    note: str | None = Field(default=None, max_length=500)

    @field_validator("name", "destination", mode="before", check_fields=False)
    @classmethod
    def strip_required_text(cls, value: object) -> object:
        return _strip_text(value)

    @field_validator("origin", "note", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: object) -> object:
        stripped = _strip_text(value)
        if stripped == "":
            return None
        return stripped

    @model_validator(mode="after")
    def validate_date_range(self):
        start_date = getattr(self, "start_date", None)
        end_date = getattr(self, "end_date", None)
        if start_date is not None and end_date is not None and end_date < start_date:
            raise ValueError("end_date phải sau hoặc bằng start_date")
        return self


class TripCreate(TripBase):
    name: str = Field(..., min_length=3, max_length=100)
    destination: str = Field(..., min_length=1, max_length=120)
    start_date: date
    end_date: date
    budget: float = Field(..., gt=0)


class TripUpdate(TripBase):
    name: str | None = Field(default=None, min_length=3, max_length=100)
    destination: str | None = Field(default=None, min_length=1, max_length=120)
    start_date: date | None = None
    end_date: date | None = None
    budget: float | None = Field(default=None, gt=0)

    @model_validator(mode="after")
    def reject_explicit_nulls(self):
        non_nullable = ("name", "destination", "start_date", "end_date", "budget")
        for field_name in non_nullable:
            if field_name in self.model_fields_set and getattr(self, field_name) is None:
                raise ValueError(f"{field_name} không được để null")
        return self


class TripResponse(BaseModel):
    id: int
    name: str
    destination: str
    start_date: date
    end_date: date
    budget: float
    origin: str | None = None
    note: str | None = None

    model_config = {"from_attributes": True}
