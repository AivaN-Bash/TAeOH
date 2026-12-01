package com.taeoh.api.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "merch_items")
public class MerchItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(name = "edition_label", nullable = false)
    private String editionLabel;

    @Column(nullable = false, columnDefinition = "varchar(60) not null default 'Collectibles'")
    private String category = "Collectibles";

    @Column(name = "categories", columnDefinition = "text[]")
    private List<String> categories = new ArrayList<>();

    @Column(nullable = false, columnDefinition = "text")
    private String description;

    @Column(nullable = false)
    private String price;

    @Column(nullable = false)
    private String status = "PRE_ORDER";

    @Column(name = "statuses", columnDefinition = "text[]")
    private List<String> statuses = new ArrayList<>();

    @Column(name = "image_url", nullable = false, columnDefinition = "text")
    private String imageUrl;

    @Column(name = "google_form_url", nullable = false)
    private String googleFormUrl;

    @Column(nullable = false, columnDefinition = "boolean not null default true")
    private boolean featured = true;

    @Column(name = "display_order", nullable = false, columnDefinition = "integer not null default 0")
    private Integer displayOrder = 0;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    @PreUpdate
    public void onUpdate() {
        this.updatedAt = OffsetDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getEditionLabel() { return editionLabel; }
    public void setEditionLabel(String editionLabel) { this.editionLabel = editionLabel; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public List<String> getCategories() { return categories; }
    public void setCategories(List<String> categories) { this.categories = categories; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public String getPrice() { return price; }
    public void setPrice(String price) { this.price = price; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public List<String> getStatuses() { return statuses; }
    public void setStatuses(List<String> statuses) { this.statuses = statuses; }

    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }

    public String getGoogleFormUrl() { return googleFormUrl; }
    public void setGoogleFormUrl(String googleFormUrl) { this.googleFormUrl = googleFormUrl; }

    public boolean isFeatured() { return featured; }
    public void setFeatured(boolean featured) { this.featured = featured; }

    public Integer getDisplayOrder() { return displayOrder; }
    public void setDisplayOrder(Integer displayOrder) { this.displayOrder = displayOrder; }

    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}
