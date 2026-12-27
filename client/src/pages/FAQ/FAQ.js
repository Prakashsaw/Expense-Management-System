import React, { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  SearchOutlined,
  DownOutlined,
  QuestionCircleOutlined,
  ArrowRightOutlined,
  MailOutlined,
  CloseCircleOutlined,
} from "@ant-design/icons";
import PublicOrAuthLayout from "../../components/Layout/PublicOrAuthLayout";
import { FAQ_CATEGORIES, FAQ_ITEMS } from "../../data/faqData";
import "./FAQ.css";

const FAQ = ({ embedded = false }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [openId, setOpenId] = useState(
    embedded ? FAQ_ITEMS.find((i) => i.featured)?.id || null : FAQ_ITEMS[0]?.id || null
  );

  const isLoggedIn = Boolean(localStorage.getItem("user"));

  // Inject FAQPage JSON-LD structured data on standalone /faq page for SEO
  useEffect(() => {
    if (embedded) return undefined;
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = "expensepro-faq-jsonld";
    script.text = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ_ITEMS.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    });
    document.head.appendChild(script);
    return () => {
      const existing = document.getElementById("expensepro-faq-jsonld");
      if (existing) existing.remove();
    };
  }, [embedded]);

  const displayedItems = useMemo(() => {
    if (embedded) {
      return FAQ_ITEMS.filter((item) => item.featured).slice(0, 6);
    }

    const q = searchQuery.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      const matchCat =
        selectedCategory === "All" || item.category === selectedCategory;
      if (!matchCat) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [embedded, searchQuery, selectedCategory]);

  const categoryCounts = useMemo(() => {
    const map = { All: FAQ_ITEMS.length };
    FAQ_ITEMS.forEach((item) => {
      map[item.category] = (map[item.category] || 0) + 1;
    });
    return map;
  }, []);

  const toggleItem = (id) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  const canShowAction = (action) => {
    if (!action) return false;
    if (action.authOnly === true && !isLoggedIn) return false;
    if (action.authOnly === false && isLoggedIn) return false;
    return true;
  };

  const renderAccordion = (items) => (
    <div className="faq-accordion-list">
      {items.map((item) => {
        const isOpen = openId === item.id;
        return (
          <div
            key={item.id}
            className={`faq-accordion-item ${isOpen ? "open" : ""}`}
          >
            <button
              type="button"
              className="faq-question-btn"
              onClick={() => toggleItem(item.id)}
              aria-expanded={isOpen}
              aria-controls={`faq-answer-${item.id}`}
            >
              <div className="faq-question-copy">
                {!embedded && (
                  <span className="faq-item-cat-tag">{item.category}</span>
                )}
                <span className="faq-question-text">{item.question}</span>
              </div>
              <DownOutlined className="faq-chevron" />
            </button>

            {isOpen && (
              <div
                id={`faq-answer-${item.id}`}
                className="faq-answer-panel"
                role="region"
              >
                <p className="faq-answer-text">{item.answer}</p>
                {canShowAction(item.action) && (
                  <Link to={item.action.to} className="faq-answer-action">
                    {item.action.label} <ArrowRightOutlined />
                  </Link>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  // Compact Home Page teaser (#faq)
  if (embedded) {
    return (
      <div className="faq-embedded-container">
        <div className="faq-embedded-header">
          <span className="faq-eyebrow">
            <QuestionCircleOutlined /> Frequently Asked Questions
          </span>
          <h2 className="faq-embedded-title">Quick answers before you start</h2>
          <p className="faq-embedded-sub">
            Everything you need to know about security, budgets, bill reminders,
            group splits, and account control.
          </p>
        </div>

        {renderAccordion(displayedItems)}

        <div className="faq-embedded-footer">
          <Link to="/faq" className="faq-view-all-btn">
            View All {FAQ_ITEMS.length} FAQs <ArrowRightOutlined />
          </Link>
        </div>
      </div>
    );
  }

  // Full Searchable /faq Page
  return (
    <PublicOrAuthLayout>
      <div className="faq-page-shell">
        <div className="faq-page-container">
          {/* Hero + Instant Search */}
          <section className="faq-hero-card">
            <span className="faq-eyebrow">
              <QuestionCircleOutlined /> Help &amp; FAQ
            </span>
            <h1 className="faq-hero-title">How can we help you?</h1>
            <p className="faq-hero-sub">
              Search answers across getting started, transactions, budgets, bill
              reminders, group splitting, privacy, and account management.
            </p>

            <div className="faq-search-box">
              <SearchOutlined className="faq-search-icon" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setOpenId(null);
                }}
                placeholder="Search e.g. bill reminders, Google, delete account, Excel..."
                aria-label="Search FAQs"
                className="faq-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="faq-search-clear"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                >
                  <CloseCircleOutlined />
                </button>
              )}
            </div>
          </section>

          {/* Category Filter Chips */}
          <div className="faq-category-bar" role="tablist" aria-label="FAQ categories">
            {FAQ_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={selectedCategory === cat}
                className={`faq-cat-pill ${selectedCategory === cat ? "active" : ""}`}
                onClick={() => {
                  setSelectedCategory(cat);
                  setOpenId(null);
                }}
              >
                {cat}
                <span className="faq-cat-count">{categoryCounts[cat] || 0}</span>
              </button>
            ))}
          </div>

          {/* Results Count */}
          <div className="faq-results-meta">
            Showing <strong>{displayedItems.length}</strong>{" "}
            {displayedItems.length === 1 ? "question" : "questions"}
            {selectedCategory !== "All" && ` in ${selectedCategory}`}
            {searchQuery.trim() && ` matching "${searchQuery.trim()}"`}
          </div>

          {/* Accordions or Empty State */}
          {displayedItems.length === 0 ? (
            <div className="faq-empty-card">
              <QuestionCircleOutlined className="faq-empty-icon" />
              <h3>No matching questions found</h3>
              <p>Try a different keyword or reset your filters to browse all FAQs.</p>
              <button
                type="button"
                className="faq-reset-btn"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedCategory("All");
                }}
              >
                Show All FAQs
              </button>
            </div>
          ) : (
            renderAccordion(displayedItems)
          )}

          {/* Support Hand-off CTA */}
          <section className="faq-support-banner">
            <div>
              <h2>Still have questions?</h2>
              <p>
                Couldn&rsquo;t find the answer you were looking for? Send our team
                a message and we&rsquo;ll reply directly to your email.
              </p>
            </div>
            <Link to="/contact-us" className="faq-support-btn">
              <MailOutlined /> Contact Support
            </Link>
          </section>
        </div>
      </div>
    </PublicOrAuthLayout>
  );
};

export default FAQ;
