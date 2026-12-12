    private fun findAllNodesByXPath(root: AccessibilityNodeInfo?, xpathQuery: String): List<AccessibilityNodeInfo> {
        if (root == null || xpathQuery.isBlank()) return emptyList()
        val trimmed = xpathQuery.trim()
        val indexedWrapper = Regex("""^\((.+)\)\[(\d+)\]$""").find(trimmed)
        val cleanXPath = indexedWrapper?.groupValues?.get(1)?.trim() ?: trimmed
        
        val stepPattern = Regex("""^//([a-zA-Z0-9_.*$]+)(?:\[(.+)\])?$""")
        val match = stepPattern.find(cleanXPath)

        val targetTag: String?
        val predicateStr: String?

        if (match != null) {
            val rawTag = match.groupValues[1]
            targetTag = if (rawTag == "*" || rawTag.isBlank()) null else rawTag
            val rawPred = match.groupValues.getOrNull(2)

            val trailingIndex = Regex("""\[(\d+)\]$""").find(rawPred ?: "")
            if (trailingIndex != null) {
                predicateStr = rawPred?.substringBeforeLast('[')?.trim()
            } else {
                predicateStr = rawPred?.trim()
            }
        } else {
            targetTag = null
            predicateStr = if (cleanXPath.contains("[")) {
                cleanXPath.substringAfter("[").substringBeforeLast("]").trim()
            } else null
        }

        val conditions = parseXPathConditions(predicateStr)
        val matchedNodes = mutableListOf<AccessibilityNodeInfo>()
        collectMatchingXPathNodes(root, targetTag, conditions, matchedNodes, -1)
        return matchedNodes
    }

    private fun findAllNodesByLocator(root: AccessibilityNodeInfo, locator: Any): List<AccessibilityNodeInfo> {
        when (locator) {
            is String -> {
                val clean = locator.trim()
                if (clean.startsWith("//") || clean.startsWith("xpath:", true) || clean.startsWith("/") || clean.contains("[@")) {
                    val xp = if (clean.startsWith("xpath:", true)) clean.substringAfter("xpath:").trim() else clean
                    return findAllNodesByXPath(root, xp)
                }
                val xp = when {
                    clean.startsWith("id:", true) -> "//*[@resource-id='${clean.substringAfter("id:").trim()}']"
                    clean.startsWith("text:", true) -> "//*[contains(@text, '${clean.substringAfter("text:").trim()}')]"
                    clean.startsWith("desc:", true) -> "//*[contains(@content-desc, '${clean.substringAfter("desc:").trim()}')]"
                    else -> null
                }
                if (xp != null) {
                    return findAllNodesByXPath(root, xp)
                }
                val results = mutableListOf<AccessibilityNodeInfo>()
                fun traverse(node: AccessibilityNodeInfo?) {
                    if (node == null) return
                    val txt = node.text?.toString() ?: ""
                    val desc = node.contentDescription?.toString() ?: ""
                    val id = node.viewIdResourceName ?: ""
                    if (txt.contains(clean, true) || desc.contains(clean, true) || id.contains(clean, true)) {
                        results.add(node)
                    }
                    for (i in 0 until node.childCount) traverse(node.getChild(i))
                }
                traverse(root)
                return results
            }
            is Map<*, *> -> {
                var resId = locator["id"]?.toString() ?: locator["resourceId"]?.toString()
                var text = locator["text"]?.toString()
                var desc = locator["contentDesc"]?.toString() ?: locator["desc"]?.toString()
                var xpath = locator["xpath"]?.toString()
                val className = locator["className"]?.toString() ?: locator["class"]?.toString()
                val tag = if (className.isNullOrBlank()) "*" else className

                val kind = locator["kind"]?.toString()?.lowercase()
                val value = locator["value"]?.toString()

                if (kind != null && value != null) {
                    when (kind) {
                        "id", "resourceid" -> resId = value
                        "resourceidpattern" -> {
                            val pattern = value.replace(".*", "*")
                            if (pattern.endsWith("*")) {
                                xpath = "//$tag[starts-with(@resource-id, '${pattern.removeSuffix("*")}')]"
                            } else {
                                xpath = "//$tag[contains(@resource-id, '$pattern')]"
                            }
                        }
                        "text" -> text = value
                        "textpattern" -> {
                            val pattern = value.replace(".*", "*")
                            if (pattern.endsWith("*")) {
                                xpath = "//$tag[starts-with(@text, '${pattern.removeSuffix("*")}')]"
                            } else {
                                xpath = "//$tag[contains(@text, '$pattern')]"
                            }
                        }
                        "desc", "contentdesc" -> desc = value
                        "descpattern" -> {
                            val pattern = value.replace(".*", "*")
                            if (pattern.endsWith("*")) {
                                xpath = "//$tag[starts-with(@content-desc, '${pattern.removeSuffix("*")}')]"
                            } else {
                                xpath = "//$tag[contains(@content-desc, '$pattern')]"
                            }
                        }
                        "xpath" -> xpath = value
                    }
                }
                
                if (!className.isNullOrBlank() && xpath.isNullOrBlank()) {
                    if (!resId.isNullOrBlank()) {
                        xpath = "//$className[@resource-id='$resId']"
                    } else if (!text.isNullOrBlank()) {
                        xpath = "//$className[@text='$text']"
                    } else if (!desc.isNullOrBlank()) {
                        xpath = "//$className[@content-desc='$desc']"
                    }
                }

                if (!xpath.isNullOrBlank()) {
                    return findAllNodesByXPath(root, xpath)
                }

                val results = mutableListOf<AccessibilityNodeInfo>()
                fun traverse(node: AccessibilityNodeInfo?) {
                    if (node == null) return
                    var match = true
                    if (!resId.isNullOrBlank()) {
                        val nid = node.viewIdResourceName ?: ""
                        if (!nid.equals(resId, true) && !nid.endsWith(":id/$resId", true)) match = false
                    }
                    if (match && !text.isNullOrBlank()) {
                        val ntxt = node.text?.toString() ?: ""
                        if (!ntxt.contains(text, true)) match = false
                    }
                    if (match && !desc.isNullOrBlank()) {
                        val ndesc = node.contentDescription?.toString() ?: ""
                        if (!ndesc.contains(desc, true)) match = false
                    }
                    if (match && (!resId.isNullOrBlank() || !text.isNullOrBlank() || !desc.isNullOrBlank())) {
                        results.add(node)
                    }
                    for (i in 0 until node.childCount) traverse(node.getChild(i))
                }
                traverse(root)
                return results
            }
        }
        return emptyList()
    }

    private fun findNodeByLocator(root: AccessibilityNodeInfo, locator: Any): AccessibilityNodeInfo? {
        return findAllNodesByLocator(root, locator).firstOrNull()
    }
