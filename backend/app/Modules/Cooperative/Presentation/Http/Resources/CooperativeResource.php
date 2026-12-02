<?php

namespace Modules\Cooperative\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\DB;

class CooperativeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $legal = is_array($this->legal_information) ? $this->legal_information : [];
        $contact = is_array($this->contact_information) ? $this->contact_information : [];

        $taxCode = $legal['tax_code'] ?? $this->tax_code ?? null;
        $regNumber = $legal['registration_number'] ?? $legal['business_license'] ?? $taxCode;
        $establishedDate = $legal['established_date'] ?? null;
        $representativeName = $legal['representative_name'] ?? null;
        $representativeTitle = $legal['representative_title'] ?? 'Chủ tịch HĐQT kiêm Giám đốc';
        $charterCapital = isset($legal['charter_capital']) ? (float) $legal['charter_capital'] : null;

        $address = $contact['address'] ?? $this->address ?? null;
        $phoneNumber = $contact['phone'] ?? $contact['phone_number'] ?? $this->phone_number ?? null;
        $email = $contact['email'] ?? null;
        $website = $contact['website'] ?? null;

        $totalMembersCount = (int) DB::table('members')
            ->where('cooperative_id', $this->id)
            ->where('status', 'ACTIVE')
            ->whereNull('deleted_at')
            ->count();

        $totalProductionAreaHa = round((float) DB::table('farm_plots')
            ->join('production_units', 'farm_plots.production_unit_id', '=', 'production_units.id')
            ->where('production_units.cooperative_id', $this->id)
            ->sum('farm_plots.area'), 2);

        $missingFields = [];
        if (empty($this->legal_name)) {
            $missingFields[] = 'legal_name';
        }
        if (empty($taxCode)) {
            $missingFields[] = 'tax_code';
        }
        if (empty($representativeName)) {
            $missingFields[] = 'representative_name';
        }
        if (empty($address)) {
            $missingFields[] = 'address';
        }
        if (empty($phoneNumber)) {
            $missingFields[] = 'phone_number';
        }

        return [
            'id' => $this->id,
            'cooperative_code' => $this->cooperative_code,
            'legal_name' => $this->legal_name,
            'display_name' => $this->display_name ?? $this->legal_name,
            'tax_code' => $taxCode,
            'registration_number' => $regNumber,
            'established_date' => $establishedDate,
            'representative_name' => $representativeName,
            'representative_title' => $representativeTitle,
            'charter_capital' => $charterCapital,
            'address' => $address,
            'commune_name' => $contact['commune_name'] ?? null,
            'province_name' => $contact['province_name'] ?? null,
            'phone_number' => $phoneNumber,
            'email' => $email,
            'website' => $website,
            'total_members_count' => $totalMembersCount,
            'total_production_area_ha' => $totalProductionAreaHa,
            'legal_information' => $legal,
            'contact_information' => $contact,
            'profile_completeness' => [
                'is_complete' => empty($missingFields),
                'missing_fields' => $missingFields,
            ],
            'status' => $this->status,
        ];
    }
}

