const API_URL =
    "https://d3jgxuw3r1.execute-api.ap-south-1.amazonaws.com/dev/extract";

const MAX_IMAGE_SIZE = 3 * 1024 * 1024;

const imageInput = document.getElementById("imageInput");
const imagePreview = document.getElementById("imagePreview");
const dropArea = document.getElementById("dropArea");
const browseBtn = document.getElementById("browseBtn");
const extractBtn = document.getElementById("extractBtn");
const compareBtn = document.getElementById("compareBtn");
const resetBtn = document.getElementById("resetBtn");
const sampleBtn = document.getElementById("sampleBtn");
const detailsForm = document.getElementById("detailsForm");

const uploadPlaceholder =
    document.getElementById("uploadPlaceholder");

const comparisonBody =
    document.getElementById("comparisonBody");

const resultBox = document.getElementById("resultBox");
const resultTitle = document.getElementById("resultTitle");
const resultMessage = document.getElementById("resultMessage");
const errorBox = document.getElementById("errorBox");
const processing = document.getElementById("processing");
const fileName = document.getElementById("fileName");

let selectedFile = null;
let extractedData = null;
let previewURL = null;
let currentUserId = null;
let comparisonToken = null;
let busy = false;

const sampleData = {
    name: "RAHUL KUMAR",
    dob: "1994-08-15",
    gender: "MALE",
    aadhaarLast4: "2222",
    address: "123 CIVIL LINES, LUCKNOW, UTTAR PRADESH 226001"
};

const fields = [
    { key: "name", label: "Full Name" },
    { key: "dob", label: "Date of Birth" },
    { key: "gender", label: "Gender" },
    { key: "aadhaarLast4", label: "Aadhaar Last 4 Digits" },
    { key: "address", label: "Address" }
];


function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
}


function clearError() {
    errorBox.textContent = "";
    errorBox.hidden = true;
}


function normalize(value) {
    return String(value ?? "")
        .trim()
        .replace(/\s+/g, " ")
        .toUpperCase();
}


function convertDate(date) {

    if (!date) return "";

    const parts = String(date)
        .trim()
        .split(/[-/]/);

    if (parts.length !== 3) return "";

    if (parts[0].length === 4) {

        return `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;

    }

    return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
}


function getEnteredData() {

    const data = {};

    fields.forEach(field => {

        data[field.key] = document
            .getElementById(field.key)
            .value
            .trim();

    });

    return data;
}


function setBusy(value, message = "") {

    busy = value;

    browseBtn.disabled = value;
    imageInput.disabled = value;
    resetBtn.disabled = value;
    sampleBtn.disabled = value;

    extractBtn.disabled =
        value || !selectedFile;

    compareBtn.disabled =
        value ||
        !extractedData ||
        !currentUserId ||
        !comparisonToken;

    fields.forEach(field => {

        document.getElementById(
            field.key
        ).disabled = value;

    });

    processing.hidden = !value;

    processing.textContent = message;
}


function clearExtraction() {

    extractedData = null;
    currentUserId = null;
    comparisonToken = null;

    resultBox.hidden = true;

    compareBtn.disabled = true;

    renderComparison();
}


function fileToBase64(file) {

    return new Promise((resolve, reject) => {

        const reader = new FileReader();

        reader.onload = () => {

            const result = reader.result;

            if (
                typeof result !== "string" ||
                !result.includes(",")
            ) {

                reject(
                    new Error("Unable to encode image.")
                );

                return;
            }

            resolve(result.split(",", 2)[1]);

        };

        reader.onerror = () => {

            reject(
                new Error("Unable to read selected image.")
            );

        };

        reader.onabort = () => {

            reject(
                new Error("Image reading cancelled.")
            );

        };

        reader.readAsDataURL(file);

    });
}


async function callAPI(payload) {

    const controller = new AbortController();

    const timeoutId = setTimeout(() => {

        controller.abort();

    }, 60000);

    try {

        const response = await fetch(API_URL, {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(payload),

            signal: controller.signal,

            cache: "no-store"

        });

        let result;

        try {

            result = await response.json();

        } catch {

            throw new Error(
                `Invalid API response. HTTP ${response.status}`
            );

        }

        if (!response.ok || !result.success) {

            const error = new Error(

                result.message ||
                result.error ||
                `AWS request failed. HTTP ${response.status}`

            );

            error.status = response.status;

            throw error;
        }

        return result;

    } finally {

        clearTimeout(timeoutId);

    }
}


function handleAPIError(error) {

    if (error.name === "AbortError") {

        showError(
            "The AWS request timed out. Please try again."
        );

    } else if (error instanceof TypeError) {

        showError(
            "Unable to connect to AWS API. Check your internet connection and CORS configuration."
        );

    } else {

        showError(
            error.message || "An unexpected error occurred."
        );

    }
}


browseBtn.addEventListener("click", () => {

    if (!busy) {
        imageInput.click();
    }

});


imageInput.addEventListener("change", event => {

    if (event.target.files.length > 0) {

        selectFile(event.target.files[0]);

    }

});


dropArea.addEventListener("dragover", event => {

    event.preventDefault();

    if (!busy) {

        dropArea.classList.add("dragging");

    }

});


dropArea.addEventListener("dragleave", () => {

    dropArea.classList.remove("dragging");

});


dropArea.addEventListener("drop", event => {

    event.preventDefault();

    dropArea.classList.remove("dragging");

    if (
        !busy &&
        event.dataTransfer.files.length > 0
    ) {

        selectFile(event.dataTransfer.files[0]);

    }

});


function selectFile(file) {

    if (busy) return;

    clearError();

    if (
        !["image/jpeg", "image/png"].includes(file.type)
    ) {

        showError(
            "Please select a valid JPG or PNG image."
        );

        return;
    }

    if (file.size === 0) {

        showError("The selected image is empty.");

        return;
    }

    if (file.size > MAX_IMAGE_SIZE) {

        showError("Image size must not exceed 3 MB.");

        return;
    }

    selectedFile = file;

    clearExtraction();

    if (previewURL) {

        URL.revokeObjectURL(previewURL);

    }

    previewURL = URL.createObjectURL(file);

    imagePreview.src = previewURL;

    imagePreview.hidden = false;

    uploadPlaceholder.hidden = true;

    fileName.textContent =
        `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;

    browseBtn.textContent = "Change Image";

    extractBtn.textContent = "Upload & Extract Data";

    extractBtn.disabled = false;
}


extractBtn.addEventListener("click", async () => {

    if (busy) return;

    if (!selectedFile) {

        showError(
            "Please select an approved synthetic image."
        );

        return;
    }

    clearError();

    clearExtraction();

    setBusy(true, "Preparing image for upload...");

    extractBtn.textContent = "Processing Image...";

    try {

        const imageBase64 =
            await fileToBase64(selectedFile);

        processing.textContent =
            "Uploading image to AWS and extracting document data...";

        const result = await callAPI({

            action: "extract",

            image_base64: imageBase64

        });

        if (
            !result.extracted_data ||
            !result.userId ||
            !result.comparison_token
        ) {

            throw new Error(
                "Incomplete extraction response from AWS."
            );

        }

        const data = result.extracted_data;

        extractedData = {

            name: String(data.name || ""),

            dob: convertDate(data.dob),

            gender: normalize(data.gender),

            aadhaarLast4: String(
                data.aadhaarLast4 || ""
            ),

            address: String(data.address || "")

        };

        currentUserId = result.userId;

        comparisonToken = result.comparison_token;

        renderComparison();

        extractBtn.textContent = "Extract Again";

        console.log(
            "AWS image processing successful"
        );

        console.log(
            "Image Source:",
            result.source
        );

        console.log(
            "Upload Status:",
            result.upload_status
        );

        console.log(
            "Extraction Status:",
            result.extraction_status
        );

        console.log(
            "Database Status:",
            result.database_status
        );

    } catch (error) {

        clearExtraction();

        handleAPIError(error);

        extractBtn.textContent =
            "Upload & Extract Data";

    } finally {

        setBusy(false);

    }

});


sampleBtn.addEventListener("click", () => {

    if (busy) return;

    fields.forEach(field => {

        document.getElementById(field.key).value =
            sampleData[field.key];

    });

    resultBox.hidden = true;

    clearError();

    renderComparison();

});


document.getElementById("aadhaarLast4")
    .addEventListener("input", event => {

        event.target.value = event.target.value
            .replace(/\D/g, "")
            .slice(0, 4);

    });


detailsForm.addEventListener("submit", event => {

    event.preventDefault();

});


detailsForm.addEventListener("input", () => {

    resultBox.hidden = true;

    clearError();

    renderComparison();

});


function renderComparison(fieldResults = null) {

    const enteredData = getEnteredData();

    comparisonBody.replaceChildren();

    fields.forEach(field => {

        const entered =
            enteredData[field.key] || "";

        const extracted =
            extractedData?.[field.key] || "";

        const result =
            fieldResults?.[field.key];

        const row = document.createElement("tr");

        const labelCell =
            document.createElement("td");

        const enteredCell =
            document.createElement("td");

        const extractedCell =
            document.createElement("td");

        const statusCell =
            document.createElement("td");

        labelCell.textContent = field.label;

        enteredCell.textContent = entered || "—";

        extractedCell.textContent = extracted || "—";

        if (!result) {

            statusCell.textContent = "Pending";

            statusCell.className = "status-pending";

        } else if (result.status === "NOT_DETECTED") {

            statusCell.textContent = "Not Detected";

            statusCell.className = "status-mismatch";

        } else if (result.matched === true) {

            statusCell.textContent = "✓ Match";

            statusCell.className = "status-match";

        } else {

            statusCell.textContent = "✕ Mismatch";

            statusCell.className = "status-mismatch";

        }

        row.append(

            labelCell,

            enteredCell,

            extractedCell,

            statusCell

        );

        comparisonBody.appendChild(row);

    });
}


compareBtn.addEventListener("click", async () => {

    if (busy) return;

    clearError();

    if (
        !extractedData ||
        !currentUserId ||
        !comparisonToken
    ) {

        showError(
            "Extract document details first."
        );

        return;
    }

    if (!detailsForm.reportValidity()) {

        return;
    }

    const enteredData = getEnteredData();

    const incompleteFields = fields.filter(field =>

        !normalize(enteredData[field.key])

    );

    if (incompleteFields.length > 0) {

        showError(
            "Please complete all required fields."
        );

        return;
    }

    if (!/^\d{4}$/.test(enteredData.aadhaarLast4)) {

        showError(
            "Enter exactly four Aadhaar digits."
        );

        return;
    }

    resultBox.hidden = true;

    renderComparison();

    setBusy(
        true,
        "Comparing document information and saving results..."
    );

    compareBtn.textContent = "Comparing...";

    try {

        const result = await callAPI({

            action: "compare",

            userId: currentUserId,

            comparison_token: comparisonToken,

            entered_data: enteredData

        });

        if (
            !result.field_results ||
            result.database_status !== "UPDATED" ||
            !["MATCHED", "MISMATCHED"].includes(
                result.verification_status
            )
        ) {

            throw new Error(
                "Incomplete comparison response from AWS."
            );

        }

        renderComparison(result.field_results);

        const matchedCount =
            result.matched_fields;

        const totalFields =
            result.total_fields;

        const matchPercentage =
            result.matching_percentage;

        const allMatched =
            result.verification_status === "MATCHED";

        resultBox.hidden = false;

        if (allMatched) {

            resultBox.className =
                "result-box result-success";

            resultTitle.textContent =
                "✓ Document Data Matched Successfully";

            resultMessage.textContent =

                `${matchedCount} of ${totalFields} fields matched. ` +

                `Matching percentage: ${matchPercentage}%. ` +

                "Result saved successfully in DynamoDB.";

        } else {

            resultBox.className =
                "result-box result-failed";

            resultTitle.textContent =
                "✕ Document Data Mismatch";

            resultMessage.textContent =

                `${matchedCount} of ${totalFields} fields matched. ` +

                `Matching percentage: ${matchPercentage}%. ` +

                "Mismatch result saved successfully in DynamoDB.";

        }

        console.log(
            "Backend comparison successful"
        );

        console.log(
            "Verification Status:",
            result.verification_status
        );

        console.log(
            "Matched Fields:",
            matchedCount
        );

        console.log(
            "Total Fields:",
            totalFields
        );

        console.log(
            "Matching Percentage:",
            matchPercentage
        );

        console.log(
            "Database Status:",
            result.database_status
        );

    } catch (error) {

        resultBox.hidden = true;

        renderComparison();

        if (
            error.status === 403 ||
            error.status === 409 ||
            error.status === 410
        ) {

            clearExtraction();

            showError(
                "Comparison session is invalid or expired. Please extract the image again."
            );

        } else {

            handleAPIError(error);

        }

    } finally {

        compareBtn.textContent = "Compare Details";

        setBusy(false);

    }

});


resetBtn.addEventListener("click", () => {

    if (busy) return;

    selectedFile = null;

    extractedData = null;

    currentUserId = null;

    comparisonToken = null;

    if (previewURL) {

        URL.revokeObjectURL(previewURL);

        previewURL = null;

    }

    imageInput.value = "";

    imagePreview.removeAttribute("src");

    imagePreview.hidden = true;

    uploadPlaceholder.hidden = false;

    detailsForm.reset();

    fileName.textContent = "";

    browseBtn.textContent = "Browse Files";

    extractBtn.textContent = "Upload & Extract Data";

    compareBtn.textContent = "Compare Details";

    extractBtn.disabled = true;

    compareBtn.disabled = true;

    resultBox.hidden = true;

    resultBox.className = "result-box";

    resultTitle.textContent = "";

    resultMessage.textContent = "";

    processing.hidden = true;

    clearError();

    renderComparison();

    setBusy(false);

});


window.addEventListener("beforeunload", () => {

    if (previewURL) {

        URL.revokeObjectURL(previewURL);

    }

});


renderComparison();

setBusy(false);