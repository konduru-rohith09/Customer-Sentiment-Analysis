"""
Template-based response suggestion engine.
Generates 3 context-aware response suggestions for negative feedback
based on detected topics and keywords — no external LLM needed.
"""

# ── Base acknowledgement templates ────────────────────────────────────────────
_ACK = [
    "Thank you for taking the time to share your feedback with us.",
    "We sincerely appreciate you letting us know about your experience.",
    "We're sorry to hear that your experience did not meet your expectations.",
]

# ── Topic-specific action templates ──────────────────────────────────────────
_TOPIC_ACTIONS = {
    "Pricing": [
        "We understand your concerns about pricing and we continuously work to offer the best value.",
        "Our team is reviewing our pricing structure and we'd love to offer you a special discount on your next order.",
        "Please reach out to our billing team and we'll find a solution that works for you.",
    ],
    "UX": [
        "We hear you on the usability issues and our design team is actively working to improve the experience.",
        "Your feedback on the interface has been forwarded to our product team for immediate review.",
        "We are rolling out UI improvements shortly — your input helps us prioritize what matters most.",
    ],
    "Support": [
        "We apologize for the experience with our support team and are taking immediate steps to address this.",
        "Your complaint has been escalated to a senior support manager who will personally follow up with you.",
        "We hold our support team to high standards and this feedback will be shared in our next team review.",
    ],
    "Quality": [
        "We're sorry the product did not meet our quality standards and will arrange a replacement or refund.",
        "Our quality control team has been alerted and we take product defects very seriously.",
        "Please send us the details of the issue and we will make it right as quickly as possible.",
    ],
    "Delivery": [
        "We sincerely apologize for the delivery delay and are working with our logistics team to resolve this.",
        "We understand how frustrating delivery issues can be and will track your shipment personally.",
        "Our shipping partner has been notified and you will receive an update within 24 hours.",
    ],
    "Performance": [
        "We apologize for the performance issues you encountered and our engineering team is investigating.",
        "A hotfix for the issues you described is being prioritized by our development team.",
        "Thank you for reporting this — detailed bug reports like yours help us ship better software.",
    ],
}

_GENERIC_ACTIONS = [
    "We take all feedback seriously and will use this to improve our product and service.",
    "A member of our team will be in touch shortly to help resolve this for you.",
    "We are committed to making things right — please reach out directly and we'll prioritize your case.",
]

_CLOSING = [
    "We value your patronage and look forward to restoring your confidence in us.",
    "Thank you again for helping us improve — we hope to serve you better in the future.",
    "We appreciate your patience and are dedicated to providing you with the best experience possible.",
]


def generate_suggestions(sentiment: str, topics: list, keywords: list) -> list:
    """Return 3 tailored response suggestions. Only meaningful for Negative sentiment."""
    if sentiment != "Negative":
        return []

    suggestions = []

    # Pick topic-specific actions (use first 2 matched topics max)
    topic_actions = []
    for t in topics[:2]:
        if t in _TOPIC_ACTIONS:
            topic_actions.extend(_TOPIC_ACTIONS[t][:2])

    if not topic_actions:
        topic_actions = _GENERIC_ACTIONS

    # Build 3 distinct suggestions from ack + action + closing
    for i in range(3):
        ack    = _ACK[i % len(_ACK)]
        action = topic_actions[i % len(topic_actions)]
        close  = _CLOSING[i % len(_CLOSING)]
        suggestions.append(f"{ack} {action} {close}")

    return suggestions[:3]
