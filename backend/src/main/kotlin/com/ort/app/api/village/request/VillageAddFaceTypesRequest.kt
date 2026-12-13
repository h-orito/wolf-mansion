package com.ort.app.api.village.request

import jakarta.validation.constraints.NotNull
import jakarta.validation.constraints.Size

/** 表情差分の一括追加。[faceTypeNames] は multipart の `images` パートと同じ順で対応する。 */
data class VillageAddFaceTypesRequest(
    @field:NotNull
    @field:Size(min = 1, max = 20)
    val faceTypeNames: List<String>? = null,
)
