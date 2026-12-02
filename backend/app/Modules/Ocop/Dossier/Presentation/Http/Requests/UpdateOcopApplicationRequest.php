<?php

namespace Modules\Ocop\Dossier\Presentation\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateOcopApplicationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'application_type' => ['nullable', 'string', 'in:NEW,RE_EVALUATION,UPGRADE'],
            'target_star' => ['nullable', 'integer', 'in:3,4,5'],
            'eval_year' => ['nullable', 'integer', 'min:2020', 'max:2100'],
            'eval_batch' => ['nullable', 'string', 'max:50'],
            'eval_level' => ['nullable', 'string', 'in:PROVINCE,NATIONAL'],
            'submission_deadline' => ['nullable', 'date'],
            'commune_confirmation_status' => ['nullable', 'string', 'in:NOT_REQUESTED,PENDING,CONFIRMED,REJECTED'],
            'commune_evidence_id' => ['nullable', 'uuid'],
        ];
    }
}
