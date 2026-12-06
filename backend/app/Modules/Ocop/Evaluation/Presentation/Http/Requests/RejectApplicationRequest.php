<?php

namespace Modules\Ocop\Evaluation\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class RejectApplicationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return Gate::allows('OCOP_DECISION.APPROVE') || Gate::allows('OCOP_APPLICATION.RETURN');
    }

    public function rules(): array
    {
        return [
            'decision_number' => 'required|string|max:100',
            'decision_date' => 'required|date',
            'reason' => 'required|string|max:2000',
            'authority_reference' => 'nullable|array',
        ];
    }
}
