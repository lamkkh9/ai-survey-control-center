package com.example.xem_video.util

import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.view.accessibility.AccessibilityNodeInfo

fun findClickableButtonByText(node: AccessibilityNodeInfo?, targetText: String): AccessibilityNodeInfo? {
    if (node == null) return null
    val txt = node.text?.toString()?.trim() ?: ""
    val desc = node.contentDescription?.toString()?.trim() ?: ""

    val isMatch = txt.equals(targetText, ignoreCase = true) ||
            desc.equals(targetText, ignoreCase = true) ||
            txt.contains(targetText, ignoreCase = true) ||
            desc.contains(targetText, ignoreCase = true)

    if (isMatch) {
        val rect = Rect()
        node.getBoundsInScreen(rect)
        if (rect.width() > 20 && rect.height() > 20 && rect.left >= 0) {
            if (node.isClickable || node.className?.toString()?.contains("Button", ignoreCase = true) == true) {
                return node
            }
            var parent = node.parent
            while (parent != null) {
                if (parent.isClickable) {
                    val parentRect = Rect()
                    parent.getBoundsInScreen(parentRect)
                    if (parentRect.width() > 20 && parentRect.left >= 0) {
                        return parent
                    }
                }
                parent = parent.parent
            }
            return node
        }
    }

    for (i in 0 until node.childCount) {
        val child = node.getChild(i)
        val result = findClickableButtonByText(child, targetText)
        if (result != null) return result
        if (Build.VERSION.SDK_INT < 33 && child != null && child != result) {
            try { child.recycle() } catch (_: Exception) {}
        }
    }
    return null
}

private fun findChildTextNodeWithValidBounds(node: AccessibilityNodeInfo, screenHeight: Int): AccessibilityNodeInfo? {
    val rect = Rect()
    node.getBoundsInScreen(rect)
    val txt = node.text?.toString()?.trim() ?: ""
    val desc = node.contentDescription?.toString()?.trim() ?: ""

    if ((txt.isNotBlank() || desc.isNotBlank()) && rect.height() in 20..(screenHeight * 0.25f).toInt() && rect.width() > 50 && rect.top >= 0) {
        return node
    }

    for (i in 0 until node.childCount) {
        val child = node.getChild(i) ?: continue
        val found = findChildTextNodeWithValidBounds(child, screenHeight)
        if (found != null) return found
    }
    return null
}

fun getHumanRandomNodeClickPoint(node: AccessibilityNodeInfo, borderPercent: Float = 0.15f): Pair<Float, Float> {
    val rect = Rect()
    node.getBoundsInScreen(rect)

    val displayMetrics = android.content.res.Resources.getSystem().displayMetrics
    val screenHeight = displayMetrics.heightPixels
    val screenWidth = displayMetrics.widthPixels

    var targetRect = rect
    // Nếu bounds của node quá lớn (lớn hơn 30% chiều cao màn hình), tìm node chữ con để lấy tọa độ nút chính xác
    if (rect.height() > screenHeight * 0.30f || rect.width() > screenWidth * 0.95f) {
        val childTextNode = findChildTextNodeWithValidBounds(node, screenHeight)
        if (childTextNode != null) {
            childTextNode.getBoundsInScreen(targetRect)
        }
    }

    if (targetRect.left < 0 || targetRect.width() <= 20) {
        var p = node.parent
        while (p != null) {
            val pRect = Rect()
            p.getBoundsInScreen(pRect)
            if (pRect.left >= 0 && pRect.width() > 20 && pRect.height() < screenHeight * 0.30f) {
                targetRect = pRect
                break
            }
            p = p.parent
        }
    }

    val width = targetRect.width().toFloat()
    val height = targetRect.height().toFloat()

    val insetX = (width * borderPercent).coerceAtMost(width * 0.3f)
    val insetY = (height * borderPercent).coerceAtMost(height * 0.3f)

    val minX = (targetRect.left + insetX).coerceAtLeast(0f)
    val maxX = (targetRect.right - insetX).coerceAtLeast(minX + 1f)

    val minY = (targetRect.top + insetY).coerceAtLeast(0f)
    val maxY = (targetRect.bottom - insetY).coerceAtLeast(minY + 1f)

    val randomX = minX + (Math.random().toFloat() * (maxX - minX))
    val randomY = minY + (Math.random().toFloat() * (maxY - minY))

    return Pair(randomX, randomY)
}

fun getRandomClickPointInBounds(
    left: Int,
    top: Int,
    right: Int,
    bottom: Int,
    borderPercent: Float = 0.15f
): Pair<Float, Float> {
    val width = (right - left).toFloat()
    val height = (bottom - top).toFloat()

    val insetX = (width * borderPercent).coerceAtMost(width * 0.3f)
    val insetY = (height * borderPercent).coerceAtMost(height * 0.3f)

    val minX = left + insetX
    val maxX = (right - insetX).coerceAtLeast(minX + 1f)

    val minY = top + insetY
    val maxY = (bottom - insetY).coerceAtLeast(minY + 1f)

    val randomX = minX + (Math.random().toFloat() * (maxX - minX))
    val randomY = minY + (Math.random().toFloat() * (maxY - minY))

    return Pair(randomX, randomY)
}

fun setNodeText(node: AccessibilityNodeInfo?, text: String): Boolean {
    if (node == null) return false
    val arguments = Bundle().apply {
        putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
    }
    return node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, arguments)
}

fun findEditTextByHintOrText(node: AccessibilityNodeInfo?, target: String): AccessibilityNodeInfo? {
    if (node == null) return null
    if (node.className?.toString()?.contains("EditText", ignoreCase = true) == true) {
        val txt = node.text?.toString()
        val hint = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) node.hintText?.toString() else null
        val desc = node.contentDescription?.toString()
        if (txt?.contains(target, ignoreCase = true) == true ||
            hint?.contains(target, ignoreCase = true) == true ||
            desc?.contains(target, ignoreCase = true) == true) {
            return node
        }
    }
    for (i in 0 until node.childCount) {
        val child = node.getChild(i)
        val result = findEditTextByHintOrText(child, target)
        if (result != null) return result
        if (Build.VERSION.SDK_INT < 33 && child != null && child != result) {
            try { child.recycle() } catch (_: Exception) {}
        }
    }
    return null
}

fun findFirstEditText(node: AccessibilityNodeInfo?): AccessibilityNodeInfo? {
    if (node == null) return null
    if (node.className?.toString()?.contains("EditText", ignoreCase = true) == true) {
        return node
    }
    for (i in 0 until node.childCount) {
        val child = node.getChild(i)
        val result = findFirstEditText(child)
        if (result != null) return result
        if (Build.VERSION.SDK_INT < 33 && child != null && child != result) {
            try { child.recycle() } catch (_: Exception) {}
        }
    }
    return null
}

fun findNodeByContentDescExact(node: AccessibilityNodeInfo?, targetDesc: String): AccessibilityNodeInfo? {
    if (node == null) return null
    val desc = node.contentDescription?.toString()?.trim()
    if (desc?.equals(targetDesc, ignoreCase = true) == true) {
        return node
    }
    for (i in 0 until node.childCount) {
        val child = node.getChild(i)
        val childResult = findNodeByContentDescExact(child, targetDesc)
        if (childResult != null) return childResult
        if (Build.VERSION.SDK_INT < 33 && child != null && child != childResult) {
            try { child.recycle() } catch (_: Exception) {}
        }
    }
    return null
}

fun findNodeByContentDescContaining(node: AccessibilityNodeInfo?, targetDesc: String): AccessibilityNodeInfo? {
    if (node == null) return null
    val desc = node.contentDescription?.toString()
    if (desc?.contains(targetDesc, ignoreCase = true) == true) {
        return node
    }
    for (i in 0 until node.childCount) {
        val child = node.getChild(i)
        val childResult = findNodeByContentDescContaining(child, targetDesc)
        if (childResult != null) return childResult
        if (Build.VERSION.SDK_INT < 33 && child != null && child != childResult) {
            try { child.recycle() } catch (_: Exception) {}
        }
    }
    return null
}

fun findTextViewByTextExact(node: AccessibilityNodeInfo?, targetText: String): AccessibilityNodeInfo? {
    if (node == null) return null
    val className = node.className?.toString() ?: ""
    val txt = node.text?.toString()?.trim() ?: ""

    if (className.contains("TextView", ignoreCase = true) && txt.equals(targetText, ignoreCase = true)) {
        return node
    }

    for (i in 0 until node.childCount) {
        val child = node.getChild(i)
        val childResult = findTextViewByTextExact(child, targetText)
        if (childResult != null) return childResult
        if (Build.VERSION.SDK_INT < 33 && child != null && child != childResult) {
            try { child.recycle() } catch (_: Exception) {}
        }
    }
    return null
}

fun findNodeByText(node: AccessibilityNodeInfo?, targetText: String): AccessibilityNodeInfo? {
    if (node == null) return null
    val txt = node.text?.toString()
    if (txt?.equals(targetText, ignoreCase = true) == true) {
        return node
    }
    for (i in 0 until node.childCount) {
        val child = node.getChild(i)
        val childResult = findNodeByText(child, targetText)
        if (childResult != null) return childResult
        if (Build.VERSION.SDK_INT < 33 && child != null && child != childResult) {
            try { child.recycle() } catch (_: Exception) {}
        }
    }
    return null
}

fun findNodeByTextContaining(node: AccessibilityNodeInfo?, targetText: String): AccessibilityNodeInfo? {
    if (node == null) return null
    val txt = node.text?.toString()
    if (txt?.contains(targetText, ignoreCase = true) == true) {
        return node
    }
    for (i in 0 until node.childCount) {
        val child = node.getChild(i)
        val childResult = findNodeByTextContaining(child, targetText)
        if (childResult != null) return childResult
        if (Build.VERSION.SDK_INT < 33 && child != null && child != childResult) {
            try { child.recycle() } catch (_: Exception) {}
        }
    }
    return null
}

fun findAllNodes(node: AccessibilityNodeInfo?, result: MutableList<AccessibilityNodeInfo> = mutableListOf()): List<AccessibilityNodeInfo> {
    if (node == null) return result
    result.add(node)
    for (i in 0 until node.childCount) {
        val child = node.getChild(i)
        if (child != null) {
            findAllNodes(child, result)
        }
    }
    return result
}

fun findAllButtons(node: AccessibilityNodeInfo?, result: MutableList<AccessibilityNodeInfo> = mutableListOf()): List<AccessibilityNodeInfo> {
    if (node == null) return result
    val isBtn = node.className?.toString()?.contains("Button", ignoreCase = true) == true ||
            node.isClickable
    if (isBtn) {
        val rect = Rect()
        node.getBoundsInScreen(rect)
        if (rect.width() > 10 && rect.height() > 10) {
            result.add(node)
        }
    }
    for (i in 0 until node.childCount) {
        val child = node.getChild(i)
        if (child != null) {
            findAllButtons(child, result)
        }
    }
    return result
}

fun findAllTextViews(node: AccessibilityNodeInfo?, result: MutableList<AccessibilityNodeInfo> = mutableListOf()): List<AccessibilityNodeInfo> {
    if (node == null) return result

    val className = node.className?.toString() ?: ""
    val txt = node.text?.toString()?.trim() ?: ""
    val desc = node.contentDescription?.toString()?.trim() ?: ""

    val isTextNode = className.contains("TextView", ignoreCase = true) ||
            className.contains("Text", ignoreCase = true) ||
            txt.isNotBlank() ||
            desc.isNotBlank()

    if (isTextNode && (txt.isNotBlank() || desc.isNotBlank())) {
        val rect = Rect()
        node.getBoundsInScreen(rect)
        if (rect.width() > 10 && rect.height() > 10) {
            result.add(node)
        }
    }

    for (i in 0 until node.childCount) {
        val child = node.getChild(i)
        if (child != null) {
            findAllTextViews(child, result)
        }
    }
    return result
}
