import React from "react";
import { useRouter } from "next/router";
import { useKeystone } from "@keystone-6/core/admin-ui/context";
import { ColumnsContainer } from "@md-code/components/containers";
import { Input } from "@md-code/components/input";
import { EditItemForm, PageContainer } from "@/admin/sections";

const GenericEditPage = () => {
    const router = useRouter();
    const { adminMeta } = useKeystone();
    const { listKey, id } = router.query;

    const list = Object.values(adminMeta?.lists || {}).find(l => l.path === listKey);
    const listName = list?.key || (typeof listKey === 'string' ? listKey : '');

    if (!listName || !id) return null;

    return (
        <PageContainer header={`Edit ${listName}`}>
            <ColumnsContainer $colsRatio={["2fr", "1fr"]} className="py-4">
                <EditItemForm
                    itemId={id as string}
                    listName={listName}
                />
                <div className="flex gap-1 py-6">
                    <Input value={id} readOnly />
                </div>
            </ColumnsContainer>
        </PageContainer>
    );
};

export default GenericEditPage;
