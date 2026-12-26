import { NextResponse } from "next/server";
import { PPSR_SEARCH_PRICE } from "@/lib/ppsr";

export const dynamic = "force-static";

/**
 * GET /au-ppsr/sample: free. Clearly labelled EXAMPLE payloads (sample: true) showing the
 * exact response shape of each search route. Fictional data, never a real register search.
 */
const SAMPLE_TOKEN = "SAMPLE_TOKEN";

const organisation = {
  brand: "Milypay",
  service: "au-ppsr",
  sample: true,
  searchId: "5001",
  status: "completed",
  search: { kind: "organisation_grantor", identifierType: "acn", identifier: "004028077" },
  resultCount: 1,
  searchNumber: "000000000001",
  searchedAt: "2026-01-15T10:00:00+11:00",
  entity: { name: "EXAMPLE ORGANISATION PTY LTD", abn: null, acn: "004028077", type: null, status: null, address: null },
  registrations: [
    {
      registrationNumber: "202601150000042",
      changeNumber: "1",
      registrationStart: "2026-01-15T00:00:00+11:00",
      registrationEnd: "2033-01-15T00:00:00+11:00",
      collateralType: "commercial property",
      collateralClass: "All present and after-acquired property",
      collateralDescription: null,
      serialNumber: null,
      serialNumberType: null,
      grantorName: "EXAMPLE ORGANISATION PTY LTD",
      grantorNumber: "004028077",
      securedPartyName: "EXAMPLE FINANCE PTY LTD",
      spgNumber: "100042",
      isPmsi: false,
      registrationKind: "standard",
    },
  ],
  vehicleData: null,
  certificates: [
    {
      certificateNumber: "0000000000010001",
      registrationNumber: "202601150000042",
      status: "completed",
      downloadUrl: `/au-ppsr/searches/5001/certificates/0000000000010001?token=${SAMPLE_TOKEN}`,
    },
  ],
  environment: "sandbox",
  source: "Australian personal property securities register",
  token: SAMPLE_TOKEN,
};

const serial = {
  ...organisation,
  searchId: "5002",
  search: { kind: "serial_number", serialType: "vin", serial: "6FPAAAJGSWB123456" },
  entity: { name: "EXAMPLE VEHICLE", abn: null, acn: null, type: null, status: null, address: null },
  registrations: [
    {
      ...organisation.registrations[0],
      collateralType: "motor vehicle",
      collateralClass: "Motor vehicle",
      serialNumber: "6FPAAAJGSWB123456",
      serialNumberType: "VIN",
      grantorName: "EXAMPLE GRANTOR",
      grantorNumber: null,
    },
  ],
  vehicleData: {
    verificationStatus: "Found",
    vehicles: [
      {
        vin: "6FPAAAJGSWB123456",
        make: "EXAMPLE",
        model: "MODEL",
        year: "2024",
        colour: "WHITE",
        bodyType: "SEDAN",
        engineNumber: "ENG000001",
        registrationPlate: "ABC123",
        registrationExpiry: "15 Jan 2027",
        stolen: null,
        writtenOff: null,
      },
    ],
  },
  certificates: [
    {
      certificateNumber: "0000000000020001",
      registrationNumber: "202601150000042",
      status: "completed",
      downloadUrl: `/au-ppsr/searches/5002/certificates/0000000000020001?token=${SAMPLE_TOKEN}`,
    },
  ],
};

const registration = {
  ...organisation,
  searchId: "5003",
  search: { kind: "registration_number", registrationNumber: "201905030000278" },
  registrations: [{ ...organisation.registrations[0], registrationNumber: "201905030000278" }],
  certificates: [],
};

const pending = {
  brand: "Milypay",
  service: "au-ppsr",
  sample: true,
  httpStatus: 202,
  searchId: "5004",
  status: "pending",
  search: { kind: "organisation_grantor", identifierType: "abn", identifier: "49004028077" },
  resultCount: null,
  searchNumber: null,
  searchedAt: null,
  entity: null,
  registrations: [],
  vehicleData: null,
  certificates: [],
  environment: "sandbox",
  source: "Australian personal property securities register",
  statusUrl: `/au-ppsr/searches/5004?token=${SAMPLE_TOKEN}`,
  hint: "Search is still processing. Poll statusUrl every 3-5 seconds until status is completed.",
  token: SAMPLE_TOKEN,
};

export async function GET() {
  return NextResponse.json(
    {
      brand: "Milypay",
      service: "au-ppsr",
      sample: true,
      free: true,
      notice:
        "EXAMPLE DATA ONLY (sample: true). These payloads show the response shape of each route; they are fictional and are not results from the register.",
      price: PPSR_SEARCH_PRICE,
      samples: {
        "GET /au-ppsr/organisation?acn=004028077": organisation,
        "GET /au-ppsr/serial?vin=6FPAAAJGSWB123456": serial,
        "GET /au-ppsr/registration?number=201905030000278": registration,
        "GET /au-ppsr/organisation?abn=49004028077 (still processing, HTTP 202)": pending,
      },
      errors: {
        "400": { error: "ACN check digit is invalid.", code: "invalid_acn_checksum", hint: "Check the number; you were not charged.", brand: "Milypay" },
        "503": {
          error: "Australian security-interest searches are not available yet. You were not charged.",
          code: "UPSTREAM_NOT_CONFIGURED",
          brand: "Milypay",
          sample: "/au-ppsr/sample",
        },
      },
      catalogue: "https://milypay.xyz/api/au-ppsr",
    },
    { headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
